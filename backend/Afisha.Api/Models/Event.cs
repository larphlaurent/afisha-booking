namespace Afisha.Api.Models;

public class Event
{
    public int Id { get; set; }
    public string Title { get; set; } = "";
    public string Genre { get; set; } = "";
    public string Description { get; set; } = "";
    public int DurationMinutes { get; set; }
    /// <summary>Возрастной рейтинг: 0, 6, 12, 16 или 18.</summary>
    public int AgeRating { get; set; }
    public int VenueId { get; set; }
    public Venue Venue { get; set; } = null!;
    public DateTime CreatedAt { get; set; }

    public ICollection<Session> Sessions { get; set; } = new List<Session>();
}