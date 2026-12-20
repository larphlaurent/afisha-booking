using Afisha.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace Afisha.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<Venue> Venues => Set<Venue>();
    public DbSet<Event> Events => Set<Event>();
    public DbSet<Session> Sessions => Set<Session>();
    public DbSet<Booking> Bookings => Set<Booking>();
    public DbSet<BookingSeat> BookingSeats => Set<BookingSeat>();
    public DbSet<AdminUser> AdminUsers => Set<AdminUser>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Venue>(e =>
        {
            e.Property(v => v.Name).HasMaxLength(120).IsRequired();
            e.Property(v => v.Address).HasMaxLength(200).IsRequired();
        });

        modelBuilder.Entity<Event>(e =>
        {
            e.Property(x => x.Title).HasMaxLength(150).IsRequired();
            e.Property(x => x.Genre).HasMaxLength(60).IsRequired();
            e.Property(x => x.Description).HasMaxLength(2000).IsRequired();
            e.HasIndex(x => x.Genre);
            e.HasOne(x => x.Venue)
                .WithMany(v => v.Events)
                .HasForeignKey(x => x.VenueId)
                .OnDelete(DeleteBehavior.Restrict);
        });

        modelBuilder.Entity<Session>(e =>
        {
            e.HasIndex(x => x.StartsAt);
            e.HasOne(x => x.Event)
                .WithMany(ev => ev.Sessions)
                .HasForeignKey(x => x.EventId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Booking>(e =>
        {
            e.Property(x => x.Code).HasMaxLength(20).IsRequired();
            e.HasIndex(x => x.Code).IsUnique();
            e.Property(x => x.CustomerName).HasMaxLength(100).IsRequired();
            e.Property(x => x.Email).HasMaxLength(200).IsRequired();
            e.Property(x => x.Phone).HasMaxLength(30).IsRequired();
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20).IsRequired();
            e.HasIndex(x => x.CreatedAt);
            e.HasOne(x => x.Session)
                .WithMany(s => s.Bookings)
                .HasForeignKey(x => x.SessionId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<BookingSeat>(e =>
        {
            e.HasOne(x => x.Booking)
                .WithMany(b => b.Seats)
                .HasForeignKey(x => x.BookingId)
                .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Session)
                .WithMany()
                .HasForeignKey(x => x.SessionId)
                .OnDelete(DeleteBehavior.Cascade);
            // Ключевая защита от двойного бронирования на уровне БД:
            // одно и то же место сеанса может иметь только одну активную запись.
            e.HasIndex(x => new { x.SessionId, x.Row, x.Number })
                .IsUnique()
                .HasFilter("\"IsActive\" = 1")
                .HasDatabaseName("UX_BookingSeats_ActiveSeat");
        });

        modelBuilder.Entity<AdminUser>(e =>
        {
            e.Property(x => x.Username).HasMaxLength(60).IsRequired();
            e.HasIndex(x => x.Username).IsUnique();
            e.Property(x => x.PasswordHash).HasMaxLength(300).IsRequired();
        });
    }
}