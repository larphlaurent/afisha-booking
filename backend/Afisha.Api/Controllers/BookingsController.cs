using System.Text.RegularExpressions;
using Afisha.Api.Contracts;
using Afisha.Api.Data;
using Afisha.Api.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Afisha.Api.Controllers;

[ApiController]
[Route("api/bookings")]
public partial class BookingsController(AppDbContext db, BookingService bookingService) : AppControllerBase
{
    [HttpPost]
    public async Task<ActionResult<BookingDto>> Create([FromBody] CreateBookingRequest request, CancellationToken ct)
    {
        var errors = new Dictionary<string, string[]>();

        if (request.SessionId <= 0)
            errors["sessionId"] = ["Укажите сеанс."];

        var customerName = request.CustomerName?.Trim() ?? "";
        if (customerName.Length is < 2 or > 100)
            errors["customerName"] = ["Укажите имя (от 2 до 100 символов)."];

        var email = request.Email?.Trim() ?? "";
        if (email.Length is 0 or > 200 || !EmailRegex().IsMatch(email))
            errors["email"] = ["Укажите корректный email."];

        var phone = request.Phone?.Trim() ?? "";
        if (!IsValidPhone(phone))
            errors["phone"] = ["Укажите корректный номер телефона (от 10 до 15 цифр)."];

        var seats = request.Seats ?? [];
        if (seats.Count is < 1 or > BookingService.MaxSeatsPerBooking)
            errors["seats"] = [$"Выберите от 1 до {BookingService.MaxSeatsPerBooking} мест."];
        else if (seats.Any(s => s.Row < 1 || s.Number < 1))
            errors["seats"] = ["Некорректные координаты места."];
        else if (seats.Select(s => (s.Row, s.Number)).Distinct().Count() != seats.Count)
            errors["seats"] = ["Места в одном бронировании не должны повторяться."];

        if (errors.Count > 0)
            return ValidationProblemResult(errors);

        var result = await bookingService.CreateAsync(request, ct);
        switch (result.Outcome)
        {
            case BookingOutcome.Created:
                return CreatedAtAction(nameof(GetByCode), new { code = result.Booking!.Code }, result.Booking);
            case BookingOutcome.SessionNotFound:
                return NotFoundProblem("Сеанс не найден.");
            case BookingOutcome.SessionInPast:
                return Problem(
                    statusCode: StatusCodes.Status400BadRequest,
                    title: "Запись закрыта",
                    detail: "Сеанс уже начался или прошёл, бронирование невозможно.");
            case BookingOutcome.InvalidSeats:
                return ValidationProblemResult(new Dictionary<string, string[]>
                {
                    ["seats"] = ["Выбранные места отсутствуют в схеме зала."]
                });
            case BookingOutcome.SeatsTaken:
                var conflictList = string.Join(", ", (result.Conflicts ?? []).Select(c => $"ряд {c.Row}, место {c.Number}"));
                return Problem(
                    statusCode: StatusCodes.Status409Conflict,
                    title: "Места уже заняты",
                    detail: string.IsNullOrEmpty(conflictList)
                        ? "Выбранные места уже забронированы. Обновите схему зала и выберите другие места."
                        : $"Уже забронированы: {conflictList}. Обновите схему зала и выберите другие места.");
            case BookingOutcome.Busy:
                Response.Headers.RetryAfter = "1";
                return Problem(
                    statusCode: StatusCodes.Status503ServiceUnavailable,
                    title: "Сервер занят",
                    detail: "Не удалось обработать бронирование из-за высокой нагрузки. Попробуйте ещё раз.");
            default:
                return Problem(statusCode: StatusCodes.Status500InternalServerError, title: "Ошибка сервера");
        }
    }

    [HttpGet("{code}")]
    public async Task<ActionResult<BookingDto>> GetByCode(string code, CancellationToken ct)
    {
        var normalized = code.Trim().ToUpperInvariant();
        var booking = await db.Bookings.AsNoTracking()
            .Include(b => b.Seats)
            .Include(b => b.Session).ThenInclude(s => s.Event).ThenInclude(e => e.Venue)
            .FirstOrDefaultAsync(b => b.Code == normalized, ct);
        if (booking is null)
            return NotFoundProblem("Бронирование с таким кодом не найдено.");

        return Ok(BookingService.MapBooking(booking, booking.Session, booking.Session.Event.Venue));
    }

    private static bool IsValidPhone(string phone)
    {
        if (phone.Length is < 10 or > 25 || !PhoneCharsRegex().IsMatch(phone))
            return false;
        var digits = phone.Count(char.IsDigit);
        return digits is >= 10 and <= 15;
    }

    [GeneratedRegex(@"^[^@\s]+@[^@\s]+\.[^@\s]+$")]
    private static partial Regex EmailRegex();

    [GeneratedRegex(@"^[+\d\s()\-]+$")]
    private static partial Regex PhoneCharsRegex();
}