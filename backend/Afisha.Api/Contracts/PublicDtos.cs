namespace Afisha.Api.Contracts;

public record PagedResult<T>(IReadOnlyList<T> Items, int Page, int PageSize, int TotalCount, int TotalPages);

public record VenueDto(int Id, string Name, string Address, int Rows, int SeatsPerRow);

public record EventListItemDto(
    int Id,
    string Title,
    string Genre,
    int AgeRating,
    int DurationMinutes,
    int VenueId,
    string VenueName,
    string VenueAddress,
    DateTime? NextSessionAt,
    int UpcomingSessionsCount);

public record SessionPublicDto(int Id, DateTime StartsAt, int SeatsTotal, int SeatsAvailable);

public record EventDetailsDto(
    int Id,
    string Title,
    string Genre,
    string Description,
    int AgeRating,
    int DurationMinutes,
    VenueDto Venue,
    IReadOnlyList<SessionPublicDto> Sessions);

public record SeatDto(int Row, int Number, bool IsAvailable);

public record SessionSeatsDto(
    int SessionId,
    int EventId,
    string EventTitle,
    string Genre,
    int AgeRating,
    int DurationMinutes,
    DateTime StartsAt,
    VenueDto Venue,
    IReadOnlyList<SeatDto> Seats);

public record SeatRefDto(int Row, int Number);

public record SessionInfoDto(
    int Id,
    int EventId,
    string EventTitle,
    DateTime StartsAt,
    string VenueName,
    string VenueAddress);

public record BookingDto(
    string Code,
    string Status,
    DateTime CreatedAt,
    DateTime? CancelledAt,
    string CustomerName,
    string Email,
    string Phone,
    int SeatsCount,
    IReadOnlyList<SeatRefDto> Seats,
    SessionInfoDto Session);

public record FiltersDto(IReadOnlyList<string> Genres, IReadOnlyList<int> AgeRatings);

public record SeatPosition(int Row, int Number);

public class CreateBookingRequest
{
    public int SessionId { get; set; }
    public List<SeatPosition>? Seats { get; set; }
    public string? CustomerName { get; set; }
    public string? Email { get; set; }
    public string? Phone { get; set; }
}