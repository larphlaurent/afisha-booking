namespace Afisha.Api.Models;

public class BookingSeat
{
    public int Id { get; set; }
    public int BookingId { get; set; }
    public Booking Booking { get; set; } = null!;
    public int SessionId { get; set; }
    public Session Session { get; set; } = null!;
    public int Row { get; set; }
    public int Number { get; set; }
    /// <summary>
    /// true - место занято активной бронью. При отмене брони становится false и освобождает место.
    /// Уникальный частичный индекс в БД запрещает две активные записи на одно место одного сеанса.
    /// </summary>
    public bool IsActive { get; set; } = true;
}