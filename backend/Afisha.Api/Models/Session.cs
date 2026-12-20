namespace Afisha.Api.Models;

public class Session
{
    public int Id { get; set; }
    public int EventId { get; set; }
    public Event Event { get; set; } = null!;
    /// <summary>Местное время площадки (без часового пояса), формат ISO 8601.</summary>
    public DateTime StartsAt { get; set; }

    public ICollection<Booking> Bookings { get; set; } = new List<Booking>();
}