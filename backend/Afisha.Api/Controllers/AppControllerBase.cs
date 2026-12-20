using Microsoft.AspNetCore.Mvc;

namespace Afisha.Api.Controllers;

public abstract class AppControllerBase : ControllerBase
{
    protected ActionResult NotFoundProblem(string detail)
        => Problem(statusCode: StatusCodes.Status404NotFound, title: "Не найдено", detail: detail);

    protected ActionResult ConflictProblem(string detail)
        => Problem(statusCode: StatusCodes.Status409Conflict, title: "Конфликт", detail: detail);

    protected ActionResult ValidationProblemResult(Dictionary<string, string[]> errors)
        => ValidationProblem(new ValidationProblemDetails(errors) { Title = "Ошибка валидации" });
}