using Afisha.Api.Contracts;
using Afisha.Api.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Afisha.Api.Controllers;

[ApiController]
[Route("api/sessions")]
public class SessionsController(AppDbContext db) : AppControllerBase
{
    [HttpGet("{id:int}/seats")]
    public async Task<ActionResult<SessionSeatsDto>> GetSeats(int id, CancellationToken ct)
    {
        var session = await db.Sessions.AsNoTracking()
            .Include(s => s.Event).ThenInclude(e => e.Venue)
            .FirstOrDefaultAsync(s => s.Id == id, ct);
        if (session is null)
            return NotFoundProblem("Сеанс не найден.");

        var venue = session.Event.Venue;
        var taken = await db.BookingSeats.AsNoTracking()
            .Where(bs => bs.SessionId == id && bs.IsActive)
            .Select(bs => new { bs.Row, bs.Number })
            .ToListAsync(ct);
        var takenSet = taken.Select(t => (t.Row, t.Number)).ToHashSet();

        var seats = new List<SeatDto>(venue.Rows * venue.SeatsPerRow);
        for (var row = 1; row <= venue.Rows; row++)
        {
            for (var number = 1; number <= venue.SeatsPerRow; number++)
                seats.Add(new SeatDto(row, number, !takenSet.Contains((row, number))));
        }

        Response.Headers.CacheControl = "no-store";
        return Ok(new SessionSeatsDto(
            session.Id,
            session.EventId,
            session.Event.Title,
            session.Event.Genre,
            session.Event.AgeRating,
            session.Event.DurationMinutes,
            session.StartsAt,
            new VenueDto(venue.Id, venue.Name, venue.Address, venue.Rows, venue.SeatsPerRow),
            seats));
    }
}