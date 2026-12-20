using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;

namespace Afisha.Tests;

public class BookingApiTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);

    private HttpClient CreateClient() => factory.CreateClient();

    private async Task<string> LoginAsAdminAsync(HttpClient client)
    {
        var response = await client.PostAsJsonAsync("/api/admin/login", new { username = "admin", password = "admin123" });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var token = doc.RootElement.GetProperty("token").GetString();
        Assert.False(string.IsNullOrWhiteSpace(token));
        return token!;
    }

    private async Task<int> GetFirstSessionIdAsync(HttpClient client, int eventId)
    {
        var response = await client.GetAsync($"/api/events/{eventId}");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return doc.RootElement.GetProperty("sessions")[0].GetProperty("id").GetInt32();
    }

    private static object BookingPayload(int sessionId, (int Row, int Number)[] seats, string name = "Тест Тестов",
        string email = "test@example.com", string phone = "+7 999 123-45-67")
        => new
        {
            sessionId,
            seats = seats.Select(s => new { row = s.Row, number = s.Number }).ToArray(),
            customerName = name,
            email,
            phone
        };

    [Fact]
    public async Task Events_Filter_By_Genre_And_AgeRating_On_Server()
    {
        using var client = CreateClient();

        var byGenre = await client.GetFromJsonAsync<JsonElement>(
            "/api/events?genre=" + Uri.EscapeDataString("Комедия") + "&ageRating=12", JsonOptions);
        Assert.Equal(1, byGenre.GetProperty("totalCount").GetInt32());
        Assert.Equal("Соседи сверху", byGenre.GetProperty("items")[0].GetProperty("title").GetString());

        var byAge = await client.GetFromJsonAsync<JsonElement>("/api/events?ageRating=18", JsonOptions);
        Assert.Equal(1, byAge.GetProperty("totalCount").GetInt32());
        Assert.Equal("Последний сеанс", byAge.GetProperty("items")[0].GetProperty("title").GetString());
    }

    [Fact]
    public async Task Events_Filter_By_Date_Returns_Only_Matching_Sessions()
    {
        using var client = CreateClient();
        var tomorrow = DateTime.Today.AddDays(1).ToString("yyyy-MM-dd");

        var response = await client.GetFromJsonAsync<JsonElement>(
            $"/api/events?dateFrom={tomorrow}&dateTo={tomorrow}&pageSize=50", JsonOptions);

        var items = response.GetProperty("items").EnumerateArray().ToList();
        Assert.NotEmpty(items);
        Assert.Contains(items, i => i.GetProperty("title").GetString() == "Кот и маяк");
        Assert.All(items, i => Assert.StartsWith(tomorrow, i.GetProperty("nextSessionAt").GetString()));
    }

    [Fact]
    public async Task Seats_Endpoint_Returns_Full_Hall_With_Seeded_Taken_Seats()
    {
        using var client = CreateClient();
        var sessionId = await GetFirstSessionIdAsync(client, 1);

        var seats = await client.GetFromJsonAsync<JsonElement>($"/api/sessions/{sessionId}/seats", JsonOptions);

        Assert.Equal(8, seats.GetProperty("venue").GetProperty("rows").GetInt32());
        Assert.Equal(12, seats.GetProperty("venue").GetProperty("seatsPerRow").GetInt32());
        var list = seats.GetProperty("seats").EnumerateArray().ToList();
        Assert.Equal(96, list.Count);

        var seededTaken = list.Where(s =>
            (s.GetProperty("row").GetInt32() == 3 && s.GetProperty("number").GetInt32() is 5 or 6)).ToList();
        Assert.Equal(2, seededTaken.Count);
        Assert.All(seededTaken, s => Assert.False(s.GetProperty("isAvailable").GetBoolean()));
    }

    [Fact]
    public async Task Booking_Creates_With_201_Then_Blocks_Double_Booking_With_409()
    {
        using var client = CreateClient();
        var sessionId = await GetFirstSessionIdAsync(client, 2); // "Тихий август"

        var first = await client.PostAsJsonAsync("/api/bookings", BookingPayload(sessionId, [(7, 11), (7, 12)]));
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        var created = await first.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        var code = created.GetProperty("code").GetString()!;
        Assert.StartsWith("AF-", code);
        Assert.Equal("Active", created.GetProperty("status").GetString());
        Assert.Contains($"/api/bookings/{code}", first.Headers.Location!.ToString());
        Assert.EndsWith("Z", created.GetProperty("createdAt").GetString());

        var conflict = await client.PostAsJsonAsync("/api/bookings",
            BookingPayload(sessionId, [(7, 11)], "Другой Пользователь", "other@example.com", "+7 999 000-00-00"));
        Assert.Equal(HttpStatusCode.Conflict, conflict.StatusCode);

        var byCode = await client.GetFromJsonAsync<JsonElement>($"/api/bookings/{code}", JsonOptions);
        Assert.Equal("Active", byCode.GetProperty("status").GetString());
        Assert.Equal(2, byCode.GetProperty("seatsCount").GetInt32());
    }

    [Fact]
    public async Task Concurrent_Bookings_For_Same_Seat_Only_One_Succeeds()
    {
        using var client = CreateClient();
        var sessionId = await GetFirstSessionIdAsync(client, 4); // "Последний сеанс"

        var attempts = Enumerable.Range(1, 12)
            .Select(i => client.PostAsJsonAsync("/api/bookings",
                BookingPayload(sessionId, [(1, 1)], $"Гонщик {i}", $"racer{i}@example.com", $"+7999000{i:0000}")))
            .ToArray();
        var responses = await Task.WhenAll(attempts);

        Assert.Equal(1, responses.Count(r => r.StatusCode == HttpStatusCode.Created));
        Assert.Equal(11, responses.Count(r => r.StatusCode == HttpStatusCode.Conflict));
    }

    [Fact]
    public async Task Admin_Cancel_Frees_Seat_And_Allows_Rebooking()
    {
        using var client = CreateClient();
        var sessionId = await GetFirstSessionIdAsync(client, 6); // "Ночь джаза"

        var created = await client.PostAsJsonAsync("/api/bookings", BookingPayload(sessionId, [(10, 16)]));
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);

        var admin = CreateClient();
        var token = await LoginAsAdminAsync(admin);
        admin.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var list = await admin.GetFromJsonAsync<JsonElement>($"/api/admin/bookings?sessionId={sessionId}&status=active", JsonOptions);
        var booking = list.GetProperty("items").EnumerateArray().Single(b => b.GetProperty("seatsCount").GetInt32() == 1);
        var bookingId = booking.GetProperty("id").GetInt32();

        var cancel = await admin.PostAsync($"/api/admin/bookings/{bookingId}/cancel", null);
        Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);
        var cancelled = await cancel.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.Equal("Cancelled", cancelled.GetProperty("status").GetString());
        Assert.NotEqual(JsonValueKind.Null, cancelled.GetProperty("cancelledAt").ValueKind);

        var seats = await client.GetFromJsonAsync<JsonElement>($"/api/sessions/{sessionId}/seats", JsonOptions);
        var freed = seats.GetProperty("seats").EnumerateArray()
            .Single(s => s.GetProperty("row").GetInt32() == 10 && s.GetProperty("number").GetInt32() == 16);
        Assert.True(freed.GetProperty("isAvailable").GetBoolean());

        var rebook = await client.PostAsJsonAsync("/api/bookings",
            BookingPayload(sessionId, [(10, 16)], "Новый Покупатель", "new@example.com", "+7 999 111-22-33"));
        Assert.Equal(HttpStatusCode.Created, rebook.StatusCode);

        var secondCancel = await admin.PostAsync($"/api/admin/bookings/{bookingId}/cancel", null);
        Assert.Equal(HttpStatusCode.Conflict, secondCancel.StatusCode);
    }

    [Fact]
    public async Task Booking_Validation_Rejects_Invalid_Requests()
    {
        using var client = CreateClient();
        var sessionId = await GetFirstSessionIdAsync(client, 8); // "Дорога на север"

        var tooMany = await client.PostAsJsonAsync("/api/bookings",
            BookingPayload(sessionId, [(1, 1), (1, 2), (1, 3), (1, 4), (1, 5), (1, 6)]));
        Assert.Equal(HttpStatusCode.BadRequest, tooMany.StatusCode);
        var tooManyBody = await tooMany.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.True(tooManyBody.GetProperty("errors").TryGetProperty("seats", out _));

        var duplicates = await client.PostAsJsonAsync("/api/bookings", BookingPayload(sessionId, [(2, 1), (2, 1)]));
        Assert.Equal(HttpStatusCode.BadRequest, duplicates.StatusCode);

        var badContact = await client.PostAsJsonAsync("/api/bookings",
            BookingPayload(sessionId, [(2, 2)], "Тест", "not-an-email", "123"));
        Assert.Equal(HttpStatusCode.BadRequest, badContact.StatusCode);
        var badContactBody = await badContact.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        Assert.True(badContactBody.GetProperty("errors").TryGetProperty("email", out _));
        Assert.True(badContactBody.GetProperty("errors").TryGetProperty("phone", out _));

        var outsideHall = await client.PostAsJsonAsync("/api/bookings", BookingPayload(sessionId, [(99, 1)]));
        Assert.Equal(HttpStatusCode.BadRequest, outsideHall.StatusCode);

        var missingSession = await client.PostAsJsonAsync("/api/bookings", BookingPayload(999_999, [(2, 2)]));
        Assert.Equal(HttpStatusCode.NotFound, missingSession.StatusCode);
    }

    [Fact]
    public async Task Admin_Requires_Auth_And_Login_Returns_Token()
    {
        using var client = CreateClient();

        var anonymous = await client.GetAsync("/api/admin/events");
        Assert.Equal(HttpStatusCode.Unauthorized, anonymous.StatusCode);

        var wrong = await client.PostAsJsonAsync("/api/admin/login", new { username = "admin", password = "wrong-password" });
        Assert.Equal(HttpStatusCode.Unauthorized, wrong.StatusCode);

        var token = await LoginAsAdminAsync(client);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var events = await client.GetAsync("/api/admin/events");
        Assert.Equal(HttpStatusCode.OK, events.StatusCode);

        var venues = await client.GetFromJsonAsync<JsonElement>("/api/venues", JsonOptions);
        Assert.Equal(3, venues.GetArrayLength());
    }

    [Fact]
    public async Task Admin_Can_Manage_Events_And_Sessions()
    {
        using var client = CreateClient();

        var anonymous = await client.PostAsJsonAsync("/api/admin/events", new
        {
            title = "Без авторизации", genre = "Драма", description = "Описание для проверки доступа.",
            durationMinutes = 90, ageRating = 12, venueId = 1
        });
        Assert.Equal(HttpStatusCode.Unauthorized, anonymous.StatusCode);

        var token = await LoginAsAdminAsync(client);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var created = await client.PostAsJsonAsync("/api/admin/events", new
        {
            title = "Проверочный спектакль",
            genre = "Спектакль",
            description = "Временное мероприятие для интеграционного теста административной панели.",
            durationMinutes = 90,
            ageRating = 12,
            venueId = 2
        });
        Assert.Equal(HttpStatusCode.Created, created.StatusCode);
        var createdBody = await created.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        var eventId = createdBody.GetProperty("id").GetInt32();

        var startsAt = DateTime.Today.AddDays(20).AddHours(19);
        var sessionCreated = await client.PostAsJsonAsync($"/api/admin/events/{eventId}/sessions", new { startsAt });
        Assert.Equal(HttpStatusCode.Created, sessionCreated.StatusCode);
        var sessionBody = await sessionCreated.Content.ReadFromJsonAsync<JsonElement>(JsonOptions);
        var sessionId = sessionBody.GetProperty("id").GetInt32();
        Assert.Equal(60, sessionBody.GetProperty("seatsTotal").GetInt32());

        var newStartsAt = DateTime.Today.AddDays(21).AddHours(20);
        var sessionUpdated = await client.PutAsJsonAsync($"/api/admin/sessions/{sessionId}", new { startsAt = newStartsAt });
        Assert.Equal(HttpStatusCode.OK, sessionUpdated.StatusCode);

        var updated = await client.PutAsJsonAsync($"/api/admin/events/{eventId}", new
        {
            title = "Проверочный спектакль (изменён)",
            genre = "Спектакль",
            description = "Обновлённое описание мероприятия после редактирования администратором.",
            durationMinutes = 105,
            ageRating = 16,
            venueId = 2
        });
        Assert.Equal(HttpStatusCode.OK, updated.StatusCode);

        var publicEvent = await client.GetFromJsonAsync<JsonElement>($"/api/events/{eventId}", JsonOptions);
        Assert.Equal("Проверочный спектакль (изменён)", publicEvent.GetProperty("title").GetString());
        Assert.Equal(16, publicEvent.GetProperty("ageRating").GetInt32());
        Assert.Equal(newStartsAt, publicEvent.GetProperty("sessions")[0].GetProperty("startsAt").GetDateTime());

        var invalid = await client.PostAsJsonAsync("/api/admin/events", new
        {
            title = "x", genre = "", description = "коротко", durationMinutes = 1, ageRating = 99, venueId = 999
        });
        Assert.Equal(HttpStatusCode.BadRequest, invalid.StatusCode);

        var deleteSession = await client.DeleteAsync($"/api/admin/sessions/{sessionId}");
        Assert.Equal(HttpStatusCode.NoContent, deleteSession.StatusCode);

        var deleteEvent = await client.DeleteAsync($"/api/admin/events/{eventId}");
        Assert.Equal(HttpStatusCode.NoContent, deleteEvent.StatusCode);

        var afterDelete = await client.GetAsync($"/api/admin/events/{eventId}");
        Assert.Equal(HttpStatusCode.NotFound, afterDelete.StatusCode);
    }

    [Fact]
    public async Task Admin_Bookings_Filter_By_Event_Date_Status_And_Deletion_Respects_Active_Bookings()
    {
        using var client = CreateClient();
        var token = await LoginAsAdminAsync(client);
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var eventResponse = await client.PostAsJsonAsync("/api/admin/events", new
        {
            title = "Фильтрация броней",
            genre = "Драма",
            description = "Мероприятие для проверки фильтрации бронирований в админ-панели.",
            durationMinutes = 80,
            ageRating = 12,
            venueId = 1
        });
        Assert.Equal(HttpStatusCode.Created, eventResponse.StatusCode);
        var eventId = (await eventResponse.Content.ReadFromJsonAsync<JsonElement>(JsonOptions)).GetProperty("id").GetInt32();

        var sessionDay = DateTime.Today.AddDays(25);
        var sessionStartsAt = sessionDay.AddHours(18);
        var sessionResponse = await client.PostAsJsonAsync($"/api/admin/events/{eventId}/sessions", new { startsAt = sessionStartsAt });
        Assert.Equal(HttpStatusCode.Created, sessionResponse.StatusCode);
        var sessionId = (await sessionResponse.Content.ReadFromJsonAsync<JsonElement>(JsonOptions)).GetProperty("id").GetInt32();

        var bookingResponse = await client.PostAsJsonAsync("/api/bookings",
            BookingPayload(sessionId, [(4, 4), (4, 5)], "Фильтр Тестов", "filter@example.com", "+7 999 555-66-77"));
        Assert.Equal(HttpStatusCode.Created, bookingResponse.StatusCode);

        var byEvent = await client.GetFromJsonAsync<JsonElement>($"/api/admin/bookings?eventId={eventId}", JsonOptions);
        Assert.Equal(1, byEvent.GetProperty("totalCount").GetInt32());
        var bookingId = byEvent.GetProperty("items")[0].GetProperty("id").GetInt32();
        Assert.Equal("Фильтрация броней", byEvent.GetProperty("items")[0].GetProperty("eventTitle").GetString());

        var byDate = await client.GetFromJsonAsync<JsonElement>(
            $"/api/admin/bookings?eventId={eventId}&date={sessionDay:yyyy-MM-dd}", JsonOptions);
        Assert.Equal(1, byDate.GetProperty("totalCount").GetInt32());

        var otherDate = await client.GetFromJsonAsync<JsonElement>(
            $"/api/admin/bookings?eventId={eventId}&date={sessionDay.AddDays(1):yyyy-MM-dd}", JsonOptions);
        Assert.Equal(0, otherDate.GetProperty("totalCount").GetInt32());

        // Удаление мероприятия с активной бронью запрещено.
        var blockedEventDelete = await client.DeleteAsync($"/api/admin/events/{eventId}");
        Assert.Equal(HttpStatusCode.Conflict, blockedEventDelete.StatusCode);
        var blockedSessionDelete = await client.DeleteAsync($"/api/admin/sessions/{sessionId}");
        Assert.Equal(HttpStatusCode.Conflict, blockedSessionDelete.StatusCode);

        var cancel = await client.PostAsync($"/api/admin/bookings/{bookingId}/cancel", null);
        Assert.Equal(HttpStatusCode.OK, cancel.StatusCode);

        var cancelledOnly = await client.GetFromJsonAsync<JsonElement>(
            $"/api/admin/bookings?eventId={eventId}&status=cancelled", JsonOptions);
        Assert.Equal(1, cancelledOnly.GetProperty("totalCount").GetInt32());
        Assert.Equal("Cancelled", cancelledOnly.GetProperty("items")[0].GetProperty("status").GetString());

        var deleteEvent = await client.DeleteAsync($"/api/admin/events/{eventId}");
        Assert.Equal(HttpStatusCode.NoContent, deleteEvent.StatusCode);
    }
}