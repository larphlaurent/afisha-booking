namespace Afisha.Api.Models;

public class Venue
{
    public int Id { get; set; }
    public string Name { get; set; } = "";
    public string Address { get; set; } = "";
    public int Rows { get; set; }
    public int SeatsPerRow { get; set; }

    public ICollection<Event> Events { get; set; } = new List<Event>();
}