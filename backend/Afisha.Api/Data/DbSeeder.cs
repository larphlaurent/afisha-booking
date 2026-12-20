using Afisha.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Afisha.Api.Data;

public static class DbSeeder
{
    public static async Task SeedAsync(AppDbContext db, IConfiguration configuration)
    {
        await SeedAdminAsync(db, configuration);
        if (await db.Venues.AnyAsync())
            return;
        await SeedDemoAsync(db);
    }

    private static async Task SeedAdminAsync(AppDbContext db, IConfiguration configuration)
    {
        var username = configuration["Admin:Username"] ?? "admin";
        var passwordHash = configuration["Admin:PasswordHash"];
        if (string.IsNullOrWhiteSpace(passwordHash))
            throw new InvalidOperationException("Admin:PasswordHash не настроен в конфигурации.");
        if (await db.AdminUsers.AnyAsync(u => u.Username == username))
            return;

        db.AdminUsers.Add(new AdminUser { Username = username, PasswordHash = passwordHash });
        await db.SaveChangesAsync();
    }

    private static async Task SeedDemoAsync(AppDbContext db)
    {
        // Все сеансы начинаются начиная с завтрашнего дня, чтобы демо-афиша была актуальной.
        var firstDay = DateTime.Today.AddDays(1);
        DateTime At(int dayOffset, int hour, int minute = 0)
            => firstDay.AddDays(dayOffset - 1).AddHours(hour).AddMinutes(minute);

        var orbit = new Venue
        {
            Name = "Кинотеатр \"Орбита\"",
            Address = "г. Москва, ул. Пушкина, 12",
            Rows = 8,
            SeatsPerRow = 12
        };
        var premiere = new Venue
        {
            Name = "Театр \"Премьера\"",
            Address = "г. Москва, ул. Театральная, 5",
            Rows = 6,
            SeatsPerRow = 10
        };
        var resonance = new Venue
        {
            Name = "Концертный зал \"Резонанс\"",
            Address = "г. Москва, наб. Космонавтов, 8",
            Rows = 10,
            SeatsPerRow = 16
        };

        static Session AddSession(Event ev, DateTime startsAt)
        {
            var session = new Session { Event = ev, StartsAt = startsAt };
            ev.Sessions.Add(session);
            return session;
        }

        var orbit7 = new Event
        {
            Title = "Орбита 7",
            Genre = "Фантастика",
            AgeRating = 12,
            DurationMinutes = 118,
            Venue = orbit,
            CreatedAt = DateTime.UtcNow,
            Description = "Экипаж исследовательской станции \"Орбита 7\" принимает сигнал с Земли, которого не должно существовать. Пока наземный центр молчит, у команды есть двадцать часов, чтобы понять, кто на самом деле на связи."
        };
        var orbit7Tomorrow = AddSession(orbit7, At(1, 19));
        AddSession(orbit7, At(3, 21, 30));
        AddSession(orbit7, At(6, 18));
        AddSession(orbit7, At(9, 20, 30));

        var quietAugust = new Event
        {
            Title = "Тихий август",
            Genre = "Драма",
            AgeRating = 16,
            DurationMinutes = 104,
            Venue = orbit,
            CreatedAt = DateTime.UtcNow,
            Description = "Семья возвращается в дом у моря, чтобы продать его, но за одну неделю августа выясняется, что каждый из них приехал не за этим. Тихая история о разговорах, которые откладывали годами."
        };
        var quietAugustSession = AddSession(quietAugust, At(2, 18, 30));
        AddSession(quietAugust, At(5, 20));
        AddSession(quietAugust, At(8, 18, 30));

        var neighbors = new Event
        {
            Title = "Соседи сверху",
            Genre = "Комедия",
            AgeRating = 12,
            DurationMinutes = 96,
            Venue = orbit,
            CreatedAt = DateTime.UtcNow,
            Description = "Перфоратор в восемь утра, залитый потолок и объявление в подъезде - ремонт в квартире этажом выше превращается в войну двух этажей. Победит не тот, кто громче."
        };
        var neighborsTomorrow = AddSession(neighbors, At(1, 16));
        AddSession(neighbors, At(4, 19, 30));
        AddSession(neighbors, At(7, 21));
        AddSession(neighbors, At(10, 18));

        var lastShow = new Event
        {
            Title = "Последний сеанс",
            Genre = "Триллер",
            AgeRating = 18,
            DurationMinutes = 111,
            Venue = orbit,
            CreatedAt = DateTime.UtcNow,
            Description = "Киномеханик старого кинотеатра замечает, что кадры в плёнке меняются сами. Каждый ночной сеанс становится всё ближе к тому, что происходит в зале."
        };
        AddSession(lastShow, At(2, 21, 30));
        AddSession(lastShow, At(6, 22));
        AddSession(lastShow, At(11, 21, 30));

        var hamlet = new Event
        {
            Title = "Гамлет. Версия",
            Genre = "Спектакль",
            AgeRating = 16,
            DurationMinutes = 150,
            Venue = premiere,
            CreatedAt = DateTime.UtcNow,
            Description = "Классическая трагедия Шекспира в постановке, где у каждого героя свой суд, а действие происходит на глазах у зрителей. Один акт - одна версия правды."
        };
        AddSession(hamlet, At(3, 19));
        var hamletSession = AddSession(hamlet, At(7, 19));
        AddSession(hamlet, At(12, 19));

        var jazzNight = new Event
        {
            Title = "Ночь джаза",
            Genre = "Концерт",
            AgeRating = 6,
            DurationMinutes = 120,
            Venue = resonance,
            CreatedAt = DateTime.UtcNow,
            Description = "Большой оркестр и приглашённые солисты: два отделения классики свинга и современных стандартов. Концерт идёт с антрактом, после которого зал остаётся на джем-сейшн."
        };
        AddSession(jazzNight, At(2, 19, 30));
        AddSession(jazzNight, At(5, 19, 30));
        AddSession(jazzNight, At(9, 19, 30));

        var catAndLighthouse = new Event
        {
            Title = "Кот и маяк",
            Genre = "Мультфильм",
            AgeRating = 0,
            DurationMinutes = 84,
            Venue = orbit,
            CreatedAt = DateTime.UtcNow,
            Description = "Рыжий кот, который боится воды, остаётся один на берегу, когда смотритель маяка уезжает в город. Рисованная история о смелости, корабельных припасах и одном очень важном огне."
        };
        AddSession(catAndLighthouse, At(1, 11));
        AddSession(catAndLighthouse, At(2, 11));
        AddSession(catAndLighthouse, At(4, 13));
        AddSession(catAndLighthouse, At(6, 11));
        AddSession(catAndLighthouse, At(8, 13));

        var roadNorth = new Event
        {
            Title = "Дорога на север",
            Genre = "Приключения",
            AgeRating = 12,
            DurationMinutes = 127,
            Venue = orbit,
            CreatedAt = DateTime.UtcNow,
            Description = "Два брата и старый внедорожник отправляются на север, чтобы успеть на последний паром. На пути - сломанный мост, попутчица со своей картой и ночёвки под открытым небом."
        };
        AddSession(roadNorth, At(3, 18));
        AddSession(roadNorth, At(6, 20, 30));
        AddSession(roadNorth, At(10, 18));
        AddSession(roadNorth, At(13, 20, 30));

        static Booking AddBooking(
            Session session,
            string code,
            string name,
            string email,
            string phone,
            int hoursAgo,
            BookingStatus status,
            params (int Row, int Number)[] seats)
        {
            var createdAt = DateTime.UtcNow.AddHours(-hoursAgo);
            var booking = new Booking
            {
                Code = code,
                CustomerName = name,
                Email = email,
                Phone = phone,
                Status = status,
                CreatedAt = createdAt,
                CancelledAt = status == BookingStatus.Cancelled ? createdAt.AddMinutes(25) : null,
                Seats = seats.Select(s => new BookingSeat
                {
                    Session = session,
                    Row = s.Row,
                    Number = s.Number,
                    IsActive = status == BookingStatus.Active
                }).ToList()
            };
            session.Bookings.Add(booking);
            return booking;
        }

        AddBooking(orbit7Tomorrow, "AF-7K2M9QXD", "Иван Петров", "ivan.petrov@example.com", "+7 916 555-14-23", 26,
            BookingStatus.Active, (3, 5), (3, 6));
        AddBooking(orbit7Tomorrow, "AF-3N8T4WPH", "Анна Смирнова", "anna.smirnova@example.com", "+7 903 222-58-01", 20,
            BookingStatus.Active, (5, 9), (5, 10), (6, 4));
        AddBooking(quietAugustSession, "AF-9C4D2XLM", "Мария Кузнецова", "mariya.kuznetsova@example.com", "+7 925 741-09-33", 8,
            BookingStatus.Active, (2, 3), (2, 4));
        AddBooking(hamletSession, "AF-5R6B8VAK", "Сергей Орлов", "sergey.orlov@example.com", "+7 911 305-77-12", 3,
            BookingStatus.Active, (1, 5), (1, 6));
        AddBooking(neighborsTomorrow, "AF-2H7J4NQE", "Ольга Соколова", "olga.sokolova@example.com", "+7 909 611-40-28", 30,
            BookingStatus.Cancelled, (4, 7));

        db.Venues.AddRange(orbit, premiere, resonance);
        db.Events.AddRange(orbit7, quietAugust, neighbors, lastShow, hamlet, jazzNight, catAndLighthouse, roadNorth);
        await db.SaveChangesAsync();
    }
}