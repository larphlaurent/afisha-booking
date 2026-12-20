using Afisha.Api.Contracts;
using Afisha.Api.Data;
using Afisha.Api.Models;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Afisha.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/admin/events")]
public class AdminEventsController(AppDbContext db) : AppControllerBase
{
    [HttpGet]
    public async Task<ActionResult<PagedResult<AdminEventSummaryDto>>> GetAll(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken ct = default)
    {
        var errors = new Dictionary<string, string[]>();
        if (page < 1)
            errors["page"] = ["Номер страницы должен быть не меньше 1."];
        if (pageSize is < 1 or > 100)
            errors["pageSize"] = ["Размер страницы должен быть от 1 до 100."];
        if (errors.Count > 0)
            return ValidationProblemResult(errors);

        var now = DateTime.Now;
        var query = db.Events.AsNoTracking();
        var totalCount = await query.CountAsync(ct);
        var items = await query
            .OrderBy(e => e.Title)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(e => new AdminEventSummaryDto(
                e.Id,
                e.Title,
                e.Genre,
                e.AgeRating,
                e.DurationMinutes,
                e.VenueId,
                e.Venue.Name,
                e.Sessions.Count(),
                e.Sessions.Count(s => s.StartsAt >= now),
                db.BookingSeats.Count(bs => bs.IsActive && bs.Session.EventId == e.Id)))
            .ToListAsync(ct);

        var totalPages = (int)Math.Ceiling(totalCount / (double)pageSize);
        return Ok(new PagedResult<AdminEventSummaryDto>(items, page, pageSize, totalCount, totalPages));
    }

    [HttpGet("{id:int}")]
    public async Task<ActionResult<AdminEventDetailsDto>> Get(int id, CancellationToken ct)
    {
        var dto = await LoadDetailsAsync(id, ct);
        return dto is null ? NotFoundProblem("Мероприятие не найдено.") : Ok(dto);
    }

    [HttpPost]
    public async Task<ActionResult<AdminEventDetailsDto>> Create([FromBody] EventUpsertRequest request, CancellationToken ct)
    {
        var errors = Validate(request);
        var venue = await db.Venues.FirstOrDefaultAsync(v => v.Id == request.VenueId, ct);
        if (venue is null)
            errors["venueId"] = ["Выберите площадку из списка."];
        if (errors.Count > 0)
            return ValidationProblemResult(errors);

        var ev = new Event
        {
            Title = request.Title!.Trim(),
            Genre = request.Genre!.Trim(),
            Description = request.Description!.Trim(),
            DurationMinutes = request.DurationMinutes,
            AgeRating = request.AgeRating,
            VenueId = venue!.Id,
            CreatedAt = DateTime.UtcNow
        };
        db.Events.Add(ev);
        await db.SaveChangesAsync(ct);

        var dto = await LoadDetailsAsync(ev.Id, ct);
        return CreatedAtAction(nameof(Get), new { id = ev.Id }, dto);
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<AdminEventDetailsDto>> Update(int id, [FromBody] EventUpsertRequest request, CancellationToken ct)
    {
        var errors = Validate(request);
        var venue = await db.Venues.FirstOrDefaultAsync(v => v.Id == request.VenueId, ct);
        if (venue is null)
            errors["venueId"] = ["Выберите площадку из списка."];
        if (errors.Count > 0)
            return ValidationProblemResult(errors);

        var ev = await db.Events.FirstOrDefaultAsync(e => e.Id == id, ct);
        if (ev is null)
            return NotFoundProblem("Мероприятие не найдено.");

        ev.Title = request.Title!.Trim();
        ev.Genre = request.Genre!.Trim();
        ev.Description = request.Description!.Trim();
        ev.DurationMinutes = request.DurationMinutes;
        ev.AgeRating = request.AgeRating;
        ev.VenueId = venue!.Id;
        await db.SaveChangesAsync(ct);

        var dto = await LoadDetailsAsync(ev.Id, ct);
        return Ok(dto);
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken ct)
    {
        var ev = await db.Events.FirstOrDefaultAsync(e => e.Id == id, ct);
        if (ev is null)
            return NotFoundProblem("Мероприятие не найдено.");

        var hasActiveBookings = await db.BookingSeats
            .AnyAsync(bs => bs.IsActive && bs.Session.EventId == id, ct);
        if (hasActiveBookings)
        {
            return ConflictProblem(
                "Нельзя удалить мероприятие: на его сеансы есть активные бронирования. Сначала отмените их в разделе \"Бронирования\".");
        }

        db.Events.Remove(ev);
        await db.SaveChangesAsync(ct);
        return NoContent();
    }

    private static Dictionary<string, string[]> Validate(EventUpsertRequest request)
    {
        var errors = new Dictionary<string, string[]>();
        var title = request.Title?.Trim() ?? "";
        var genre = request.Genre?.Trim() ?? "";
        var description = request.Description?.Trim() ?? "";

        if (title.Length is < 2 or > 150)
            errors["title"] = ["Название должно содержать от 2 до 150 символов."];
        if (genre.Length is < 2 or > 60)
            errors["genre"] = ["Жанр должен содержать от 2 до 60 символов."];
        if (description.Length is < 10 or > 2000)
            errors["description"] = ["Описание должно содержать от 10 до 2000 символов."];
        if (request.DurationMinutes is < 10 or > 600)
            errors["durationMinutes"] = ["Продолжительность должна быть от 10 до 600 минут."];
        if (!EventRules.AgeRatings.Contains(request.AgeRating))
            errors["ageRating"] = ["Возрастной рейтинг должен быть одним из: 0, 6, 12, 16, 18."];
        if (request.VenueId <= 0)
            errors["venueId"] = ["Выберите площадку из списка."];

        return errors;
    }

    private async Task<AdminEventDetailsDto?> LoadDetailsAsync(int id, CancellationToken ct)
    {
        var ev = await db.Events.AsNoTracking()
            .Include(e => e.Venue)
            .FirstOrDefaultAsync(e => e.Id == id, ct);
        if (ev is null)
            return null;

        var totalSeats = ev.Venue.Rows * ev.Venue.SeatsPerRow;
        var sessions = await db.Sessions.AsNoTracking()
            .Where(s => s.EventId == id)
            .OrderBy(s => s.StartsAt)
            .Select(s => new AdminSessionDto(
                s.Id,
                s.StartsAt,
                totalSeats,
                db.BookingSeats.Count(bs => bs.SessionId == s.Id && bs.IsActive)))
            .ToListAsync(ct);

        return new AdminEventDetailsDto(
            ev.Id,
            ev.Title,
            ev.Genre,
            ev.Description,
            ev.AgeRating,
            ev.DurationMinutes,
            new VenueDto(ev.Venue.Id, ev.Venue.Name, ev.Venue.Address, ev.Venue.Rows, ev.Venue.SeatsPerRow),
            sessions);
    }
}