namespace Afisha.Api.Models;

public enum BookingStatus
{
    Active,
    Cancelled
}

public class Booking
{
    public int Id { get; set; }
    public string Code { get; set; } = "";
    public int SessionId { get; set; }
    public Session Session { get; set; } = null!;
    public string CustomerName { get; set; } = "";
    public string Email { get; set; } = "";
    public string Phone { get; set; } = "";
    public BookingStatus Status { get; set; } = BookingStatus.Active;
    /// <summary>Момент создания брони в UTC. Используется как временная метка для разрешения конфликтов.</summary>
    public DateTime CreatedAt { get; set; }
    public DateTime? CancelledAt { get; set; }

    public ICollection<BookingSeat> Seats { get; set; } = new List<BookingSeat>();
}