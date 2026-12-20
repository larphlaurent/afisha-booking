namespace Afisha.Api.Contracts;

public class LoginRequest
{
    public string? Username { get; set; }
    public string? Password { get; set; }
}

public record LoginResponse(string Token, string Username, DateTime ExpiresAt);

public class EventUpsertRequest
{
    public string? Title { get; set; }
    public string? Genre { get; set; }
    public string? Description { get; set; }
    public int DurationMinutes { get; set; }
    public int AgeRating { get; set; }
    public int VenueId { get; set; }
}

public class SessionUpsertRequest
{
    public DateTime StartsAt { get; set; }
}

public record AdminEventSummaryDto(
    int Id,
    string Title,
    string Genre,
    int AgeRating,
    int DurationMinutes,
    int VenueId,
    string VenueName,
    int SessionsCount,
    int UpcomingSessionsCount,
    int ActiveSeatsCount);

public record AdminSessionDto(int Id, DateTime StartsAt, int SeatsTotal, int SeatsBooked);

public record AdminEventDetailsDto(
    int Id,
    string Title,
    string Genre,
    string Description,
    int AgeRating,
    int DurationMinutes,
    VenueDto Venue,
    IReadOnlyList<AdminSessionDto> Sessions);

public record AdminBookingDto(
    int Id,
    string Code,
    string Status,
    DateTime CreatedAt,
    DateTime? CancelledAt,
    string CustomerName,
    string Email,
    string Phone,
    int SeatsCount,
    IReadOnlyList<SeatRefDto> Seats,
    int EventId,
    string EventTitle,
    int SessionId,
    DateTime SessionStartsAt,
    string VenueName);