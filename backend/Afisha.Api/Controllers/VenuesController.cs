using Afisha.Api.Contracts;
using Afisha.Api.Data;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Afisha.Api.Controllers;

[ApiController]
[Route("api/venues")]
public class VenuesController(AppDbContext db) : ControllerBase
{
    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<VenueDto>>> GetAll(CancellationToken ct)
    {
        var venues = await db.Venues.AsNoTracking()
            .OrderBy(v => v.Name)
            .Select(v => new VenueDto(v.Id, v.Name, v.Address, v.Rows, v.SeatsPerRow))
            .ToListAsync(ct);
        return Ok(venues);
    }
}