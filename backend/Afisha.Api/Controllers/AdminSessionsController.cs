using Afisha.Api.Contracts;
using Afisha.Api.Data;
using Afisha.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Afisha.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/admin")]
public class AdminSessionsController(AppDbContext db) : AppControllerBase
{
    [HttpPost("events/{eventId:int}/sessions")]
    public async Task<ActionResult<AdminSessionDto>> Create(int eventId, [FromBody] SessionUpsertRequest request, CancellationToken ct)
    {
        var errors = Validate(request);
        var ev = await db.Events.Include(e => e.Venue).FirstOrDefaultAsync(e => e.Id == eventId, ct);
        if (ev is null)
            return NotFoundProblem("Мероприятие не найдено.");
        if (errors.Count > 0)
            return ValidationProblemResult(errors);

        var session = new Session { EventId = eventId, StartsAt = request.StartsAt };
        db.Sessions.Add(session);
        await db.SaveChangesAsync(ct);

        var totalSeats = ev.Venue.Rows * ev.Venue.SeatsPerRow;
        var dto = new AdminSessionDto(session.Id, session.StartsAt, totalSeats, 0);
        return Created($"/api/admin/events/{eventId}", dto);
    }

    [HttpPut("sessions/{id:int}")]
    public async Task<ActionResult<AdminSessionDto>> Update(int id, [FromBody] SessionUpsertRequest request, CancellationToken ct)
    {
        var errors = Validate(request);
        if (errors.Count > 0)
            return ValidationProblemResult(errors);

        var session = await db.Sessions
            .Include(s => s.Event).ThenInclude(e => e.Venue)
            .FirstOrDefaultAsync(s => s.Id == id, ct);
        if (session is null)
            return NotFoundProblem("Сеанс не найден.");

        session.StartsAt = request.StartsAt;
        await db.SaveChangesAsync(ct);

        var totalSeats = session.Event.Venue.Rows * session.Event.Venue.SeatsPerRow;
        var booked = await db.BookingSeats.CountAsync(bs => bs.SessionId == id && bs.IsActive, ct);
        return Ok(new AdminSessionDto(session.Id, session.StartsAt, totalSeats, booked));
    }

    [HttpDelete("sessions/{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var session = await db.Sessions.FirstOrDefaultAsync(s => s.Id == id, ct);
        if (session is null)
            return NotFoundProblem("Сеанс не найден.");

        var hasActiveBookings = await db.BookingSeats.AnyAsync(bs => bs.IsActive && bs.SessionId == id, ct);
        if (hasActiveBookings)
        {
            return ConflictProblem(
                "Нельзя удалить сеанс: на него есть активные бронирования. Сначала отмените их в разделе \"Бронирования\".");
        }

        db.Sessions.Remove(session);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private static Dictionary<string, string[]> Validate(SessionUpsertRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        if (request.StartsAt == default)
            errors["startsAt"] = ["Укажите дату и время сеанса."];
        else if (request.StartsAt.Year is < 2000 or > 2100)
            errors["startsAt"] = ["Некорректная дата сеанса."];
        return errors;
    }
}