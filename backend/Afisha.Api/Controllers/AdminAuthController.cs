using Afisha.Api.Contracts;
using Afisha.Api.Data;
using Afisha.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace Afisha.Api.Controllers;

[ApiController]
[Route("api/admin")]
public class AdminAuthController(AppDbContext db, TokenService tokens) : AppControllerBase
{
    [HttpPost("login")]
    [AllowAnonymous]
    public async Task<ActionResult<LoginResponse>> Login([FromBody] LoginRequest request, CancellationToken ct)
    {
        var username = request.Username?.Trim() ?? "";
        var password = request.Password ?? "";
        if (username.Length == 0 || password.Length == 0)
        {
            return ValidationProblemResult(new Dictionary<string, string[]>
            {
                ["credentials"] = ["Укажите логин и пароль."]
            });
        }

        var user = await db.AdminUsers.AsNoTracking().FirstOrDefaultAsync(u => u.Username == username, ct);
        if (user is null || !PasswordHasher.Verify(password, user.PasswordHash))
        {
            return Problem(
                statusCode: StatusCodes.Status401Unauthorized,
                title: "Неверные данные для входа",
                detail: "Проверьте логин и пароль.");
        }

        var (token, expiresAt) = tokens.CreateToken(user.Username);
        return Ok(new LoginResponse(token, user.Username, expiresAt));
    }
}