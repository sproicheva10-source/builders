using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

var contentRoot = ResolveContentRoot();
var locationsPath = Path.Combine(contentRoot, "locations.json");
var citiesByRegion = JsonSerializer.Deserialize<Dictionary<string, List<string>>>(File.ReadAllText(locationsPath))
    ?? throw new InvalidDataException($"Location data at '{locationsPath}' is empty.");
var builder = WebApplication.CreateBuilder(new WebApplicationOptions
{
    Args = args,
    ContentRootPath = contentRoot,
    WebRootPath = contentRoot
});
builder.Services.Configure<JsonOptions>(options => options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.CamelCase);
var connectionString = builder.Configuration.GetConnectionString("StroiHub")
    ?? throw new InvalidOperationException("Connection string 'StroiHub' is not configured.");
var databaseProvider = builder.Configuration["DatabaseProvider"] ?? "SqlServer";
builder.Services.AddDbContextFactory<StroiHubDbContext>(options =>
{
    if (string.Equals(databaseProvider, "Sqlite", StringComparison.OrdinalIgnoreCase))
        options.UseSqlite(connectionString);
    else
        options.UseSqlServer(connectionString);
});
var app = builder.Build();
var legacyDataPath = Path.Combine(app.Environment.ContentRootPath, "data.json");
var dataLock = new object();
var dbFactory = app.Services.GetRequiredService<IDbContextFactory<StroiHubDbContext>>();
var data = LoadData(dbFactory, legacyDataPath);
var dataChanged = false;

try
{
    Console.WriteLine($"🔍 Зареждане на демо профилите...");
    if (EnsureDemoProfessionals(data, app.Environment.ContentRootPath))
        dataChanged = true;
    Console.WriteLine($"✅ Демо профилите са зареден: {data.Users.Count(u => u.Role is "professional" or "company")} майстора");
}
catch (Exception ex)
{
    Console.WriteLine($"❌ ГРЕШКА при зареждане на демо профилите: {ex.Message}");
    throw;
}

if (ConvertLegacyOfferPricesToEuro(data))
    dataChanged = true;
if (EnsureAdminAccount(data))
    dataChanged = true;
if (EnsureDemoLoginAccounts(data))
    dataChanged = true;
if (EnsureDemoReviewerAccounts(data))
    dataChanged = true;
if (EnsureProfessionalListings(data))
    dataChanged = true;
if (EnsureDemoPortfolioProjects(data))
    dataChanged = true;
if (EnsureDemoProjects(data))
    dataChanged = true;

try
{
    Console.WriteLine($"🔍 Зареждане на демо отзивите...");
    List<Review> demoReviewsAdded = EnsureDemoClientReviews(data);
    Console.WriteLine($"✅ Демо отзивите са заредени: {demoReviewsAdded.Count} нови отзива");
    if (dataChanged)
        SaveData(dbFactory, data);
    else if (demoReviewsAdded.Count > 0)
        SaveDemoReviews(dbFactory, demoReviewsAdded);
}
catch (Exception ex)
{
    Console.WriteLine($"❌ ГРЕШКА при зареждане на демо отзивите: {ex.Message}");
    throw;
}
var activeTokens = new Dictionary<string, string>();

app.MapGet("/health", () => Results.Ok(new { status = "ok" }));
app.MapGet("/", () => Results.Redirect("/index.html"));
app.MapGet("/professional-profile", (HttpRequest request) =>
{
    var query = request.QueryString;
    if (string.IsNullOrWhiteSpace(request.Query["id"]))
    {
        lock (dataLock)
        {
            var demo = data.Users
                .Where(user => user.Role == "professional" && IsDemoProfessional(user))
                .OrderByDescending(user => user.Name == "Тодор Димитров")
                .ThenBy(user => user.Name)
                .FirstOrDefault();
            if (demo is null) return Results.Redirect("/index.html#professionals");
            query = QueryString.Create("id", demo.Id);
        }
    }
    return Results.Redirect("/professional-profile.html" + query);
});
app.UseDefaultFiles();
app.UseStaticFiles();

app.MapPost("/api/auth/register", (RegisterRequest request) =>
{
    var isProfessional = request.Role == "professional";
    if (!IsValidEmail(request.Email))
        return Results.BadRequest(new { message = "Въведи валиден имейл адрес с домейн, например name@example.com." });
    if (request.Password is null || !IsValidPassword(request.Password))
        return Results.BadRequest(new { message = "Паролата трябва да е 8–128 символа и да съдържа главна и малка буква и поне една цифра." });

    if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Trim().Length > 100 ||
        string.IsNullOrWhiteSpace(request.Phone) || request.Phone.Trim().Length > 40 ||
        !IsValidPhone(request.Phone) ||
        string.IsNullOrWhiteSpace(request.City) || request.City.Trim().Length > 80 ||
        !IsValidRegion(request.Region) ||
        (isProfessional && !IsCityInRegion(citiesByRegion, request.Region, request.City)) ||
        !request.TermsAccepted || !request.PrivacyAccepted ||
        !IsValidImageDataUrl(request.ProfilePhoto, 3 * 1024 * 1024) ||
        request.Role is not ("client" or "professional" or "company") ||
        (isProfessional &&
            ((request.AdditionalCities?.Trim().Length ?? 0) > 300 ||
             string.IsNullOrWhiteSpace(request.PrimaryCategory) ||
             request.Categories is not { Count: > 0 and <= 8 } ||
             request.Services is not { Count: > 0 and <= 30 } ||
             !request.Categories.Contains(request.PrimaryCategory) ||
             request.Categories.Any(category => !IsProfessionalCategory(category)) ||
             request.Services.Any(service => string.IsNullOrWhiteSpace(service) || service.Trim().Length > 100 ||
                 !request.Categories.Any(category => IsServiceInCategory(category, service))) ||
             request.Categories.Distinct(StringComparer.Ordinal).Count() != request.Categories.Count ||
             request.Services.Distinct(StringComparer.Ordinal).Count() != request.Services.Count ||
             request.Experience is null or < 0 or > 70 ||
             string.IsNullOrWhiteSpace(request.ProfileDescription) ||
             request.ProfileDescription.Trim().Length is < 20 or > 600 ||
             request.WorkPreference is not ("Самостоятелно" or "С екип") ||
             (request.ProfessionalLink?.Trim().Length ?? 0) > 500 ||
             (!string.IsNullOrWhiteSpace(request.ProfessionalLink) &&
              (!Uri.TryCreate(request.ProfessionalLink, UriKind.Absolute, out var professionalUri) ||
               professionalUri.Scheme is not ("http" or "https")))))
        )
        return Results.BadRequest(new { message = "Попълнете всички задължителни полета с валидни данни." });

    lock (dataLock)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        if (data.Users.Any(user => user.Email == email))
            return Results.Conflict(new { message = "Вече има профил с този имейл адрес." });

        var user = new User
        {
            Id = Guid.NewGuid().ToString("N"),
            Name = request.Name.Trim(),
            Email = email,
            Password = HashPassword(request.Password),
            Role = request.Role!,
            Phone = NormalizePhone(request.Phone),
            City = request.City?.Trim() ?? "",
            Region = request.Region?.Trim() ?? "",
            AdditionalCities = request.AdditionalCities?.Trim() ?? "",
            PrimaryCategory = request.PrimaryCategory?.Trim() ?? "",
            Categories = request.Categories ?? [],
            Services = request.Services ?? [],
            WorkPreference = request.WorkPreference?.Trim() ?? "",
            ProfessionalLink = request.ProfessionalLink?.Trim() ?? "",
            ProfilePhoto = request.ProfilePhoto ?? "",
            TermsAcceptedAt = request.TermsAccepted ? DateTimeOffset.UtcNow : null,
            PrivacyAcceptedAt = request.PrivacyAccepted ? DateTimeOffset.UtcNow : null,
            ProfileDescription = request.ProfileDescription?.Trim() ?? "",
            Experience = request.Experience,
            CreatedAt = DateTimeOffset.UtcNow
        };
        data.Users.Add(user);
        if (isProfessional)
        {
            data.Listings.AddRange(user.Services.Select(service => new Listing
            {
                Id = Guid.NewGuid().ToString("N"),
                UserId = user.Id,
                Service = service,
                Title = service,
                City = user.City,
                Description = user.ProfileDescription,
                CreatedAt = user.CreatedAt
            }));
        }
        SaveData(dbFactory, data);
        var token = CreateToken();
        activeTokens[token] = user.Id;
        return Results.Ok(new { token, user = new { user.Id, user.Name, user.Email, user.Role, user.Phone, user.City, user.ProfilePhoto } });
    }
});

app.MapGet("/api/account/incoming-requests", (HttpRequest httpRequest) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    lock (dataLock)
    {
        var professional = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
        if (professional is null) return Results.NotFound(new { message = "Профилът на майстора не е намерен." });
        var projects = data.Projects.Where(project => project.ProfessionalId == userId)
            .OrderByDescending(project => project.CreatedAt)
            .Select(project => new
            {
                project.Id,
                project.Name,
                project.Phone,
                project.Description,
                project.Service,
                project.City,
                project.PreferredPeriod,
                project.ProposedPeriod,
                project.OfferedPrice,
                project.Status,
                project.CreatedAt
            })
            .ToList();
        var busyDates = GetProfessionalBusyDates(data, professional)
            .Select(date => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture))
            .ToList();
        return Results.Ok(new { requests = projects, busyDates });
    }
});

app.MapPatch("/api/account/incoming-requests/{projectId}", (HttpRequest httpRequest, string projectId, IncomingRequestUpdate request) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    if (request.Status is not ("Прието" or "Отказано" or "В процес на обсъждане" or "Приключено" or "Предложение от майстора"))
        return Results.BadRequest(new { message = "Избраният статус не е валиден." });
    lock (dataLock)
    {
        var project = data.Projects.FirstOrDefault(candidate => candidate.Id == projectId && candidate.ProfessionalId == userId);
        if (project is null) return Results.NotFound(new { message = "Запитването не е намерено." });
        var canAcceptOrDecline = project.Status == "Изпратено" && request.Status is ("Прието" or "Отказано");
        var canDeclineOffer = project.Status == "Предложение от майстора" && request.Status == "Отказано";
        var canSendOffer = project.Status is ("Изпратено" or "Предложение от майстора") &&
            request.Status == "Предложение от майстора";
        var canComplete = project.Status is ("Прието" or "В процес на обсъждане") && request.Status == "Приключено";
        if (!canAcceptOrDecline && !canDeclineOffer && !canSendOffer && !canComplete)
            return Results.Conflict(new { message = "Запитването вече е обработено или този преход не е разрешен." });
        if (request.Status == "Прието" &&
            TryParsePreferredPeriod(GetProjectPeriod(project), out var requestedStart, out var requestedEnd) &&
            data.Users.FirstOrDefault(candidate => candidate.Id == userId) is { } professional &&
            GetProfessionalBusyDates(data, professional).Any(date => date >= requestedStart && date <= requestedEnd))
            return Results.Conflict(new { message = "Периодът по тази заявка вече е зает. Свържи се с клиента за друг период." });

        if (canSendOffer)
        {
            if (!TryParseBookablePeriod(request.ProposedPeriod, out var proposedStart, out var proposedEnd))
                return Results.BadRequest(new { message = "Избери валиден период от поне два дни." });
            if (request.OfferedPrice is null || request.OfferedPrice < 0.01m || request.OfferedPrice > 100_000_000m)
                return Results.BadRequest(new { message = "Посочи цена между 0,01 и 100 000 000 евро." });
            var offerProfessional = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
            if (offerProfessional is null)
                return Results.NotFound(new { message = "Профилът на майстора не е намерен." });
            if (GetProfessionalBusyDates(data, offerProfessional)
                .Any(date => date >= proposedStart && date <= proposedEnd))
                return Results.Conflict(new { message = "Предложеният период включва зает ден. Избери друг период." });

            project.ProposedPeriod = request.ProposedPeriod!.Trim();
            project.OfferedPrice = decimal.Round(request.OfferedPrice.Value, 2);
            project.OfferedPriceCurrency = "EUR";
        }

        project.Status = request.Status;
        SaveData(dbFactory, data);
        return Results.Ok(new { project.Id, project.Status, project.ProposedPeriod, project.OfferedPrice });
    }
});

app.MapPatch("/api/account/projects/{projectId}/response", (HttpRequest httpRequest, string projectId, RequestStatusUpdate request) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    if (request.Status is not ("Прието" or "Отказано"))
        return Results.BadRequest(new { message = "Избраният отговор не е валиден." });

    lock (dataLock)
    {
        var project = data.Projects.FirstOrDefault(candidate => candidate.Id == projectId && candidate.UserId == userId);
        if (project is null) return Results.NotFound(new { message = "Заявката не е намерена." });
        if (project.Status != "Предложение от майстора")
            return Results.Conflict(new { message = "Няма чакащо предложение за тази заявка." });

        if (request.Status == "Прието")
        {
            if (!TryParseBookablePeriod(GetProjectPeriod(project), out var acceptedStart, out var acceptedEnd))
                return Results.Conflict(new { message = "Предложеният период вече не е валиден." });
            var professional = data.Users.FirstOrDefault(candidate => candidate.Id == project.ProfessionalId);
            if (professional is null)
                return Results.NotFound(new { message = "Профилът на майстора не е намерен." });
            if (GetProfessionalBusyDates(data, professional).Any(date => date >= acceptedStart && date <= acceptedEnd))
                return Results.Conflict(new { message = "Предложеният период вече е зает. Свържи се с майстора за нов период." });
        }

        project.Status = request.Status;
        SaveData(dbFactory, data);
        return Results.Ok(new { project.Id, project.Status });
    }
});

app.MapGet("/api/account/portfolio", (HttpRequest httpRequest) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
        return Results.Ok(data.PortfolioProjects.Where(project => project.UserId == userId)
            .OrderByDescending(project => project.CreatedAt)
            .Select(project => new
            {
                project.Id,
                project.Title,
                project.Category,
                ServiceCategory = GetServiceCategories(project.Category).FirstOrDefault(),
                project.Description,
                project.Budget,
                project.DurationDays,
                Image = string.IsNullOrWhiteSpace(project.Image)
                    ? (user is null ? null : GetDemoProjectImage(user))
                    : project.Image,
                project.CreatedAt
            })
            .ToList());
    }
});

app.MapPost("/api/account/portfolio", (HttpRequest httpRequest, PortfolioRequest request) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    if (!IsValidPortfolioRequest(request))
        return Results.BadRequest(new { message = "Попълни заглавие, услуга, кратко описание, бюджет и продължителност в дни. Изображението трябва да е JPG, PNG или WebP до 2 MB." });
    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
        if (user is null) return Results.NotFound(new { message = "Профилът не е намерен." });
        if (user.Role is not ("professional" or "company")) return Results.StatusCode(StatusCodes.Status403Forbidden);
        if (!data.Listings.Any(listing => listing.UserId == userId &&
            string.Equals(listing.Service, request.Category.Trim(), StringComparison.Ordinal)))
            return Results.BadRequest(new { message = "Избери услуга, която вече си добавил." });
        var project = new PortfolioProject
        {
            Id = Guid.NewGuid().ToString("N"),
            UserId = userId,
            Title = request.Title.Trim(),
            Category = request.Category.Trim(),
            Description = request.Description.Trim(),
            Budget = request.Budget,
            DurationDays = request.DurationDays!.Value,
            Image = request.Image,
            CreatedAt = DateTimeOffset.UtcNow
        };
        data.PortfolioProjects.Add(project);
        SaveData(dbFactory, data);
        return Results.Ok(new { project.Id, project.Title, project.Category, project.Description, project.Budget, project.DurationDays, project.Image, project.CreatedAt });
    }
});

app.MapPut("/api/account/portfolio/{projectId}", (HttpRequest httpRequest, string projectId, PortfolioRequest request) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    if (!IsValidPortfolioRequest(request))
        return Results.BadRequest(new { message = "Попълни заглавие, услуга, кратко описание, бюджет и продължителност в дни. Изображението трябва да е JPG, PNG или WebP до 2 MB." });
    lock (dataLock)
    {
        var project = data.PortfolioProjects.FirstOrDefault(candidate => candidate.Id == projectId && candidate.UserId == userId);
        if (project is null) return Results.NotFound(new { message = "Проектът не е намерен." });
        var category = request.Category.Trim();
        var isAvailableService = data.Listings.Any(listing => listing.UserId == userId &&
            string.Equals(listing.Service, category, StringComparison.Ordinal));
        if (!isAvailableService && !string.Equals(project.Category, category, StringComparison.Ordinal))
            return Results.BadRequest(new { message = "Избери услуга, която вече си добавил." });
        project.Title = request.Title.Trim();
        project.Category = category;
        project.Description = request.Description.Trim();
        project.Budget = request.Budget;
        project.DurationDays = request.DurationDays!.Value;
        if (!string.IsNullOrEmpty(request.Image))
            project.Image = request.Image;
        SaveData(dbFactory, data);
        return Results.Ok(new { project.Id, project.Title, project.Category, project.Description, project.Budget, project.DurationDays, project.Image, project.CreatedAt });
    }
});

app.MapDelete("/api/account/portfolio/{projectId}", (HttpRequest httpRequest, string projectId) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    lock (dataLock)
    {
        var project = data.PortfolioProjects.FirstOrDefault(candidate => candidate.Id == projectId && candidate.UserId == userId);
        if (project is null) return Results.NotFound(new { message = "Проектът не е намерен." });
        data.PortfolioProjects.Remove(project);
        SaveData(dbFactory, data);
        return Results.Ok(new { message = "Проектът е премахнат." });
    }
});

app.MapPost("/api/auth/login", (LoginRequest request) =>
{
    if (string.IsNullOrWhiteSpace(request.Email) || request.Password is null)
        return Results.Unauthorized();
    lock (dataLock)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var user = data.Users.FirstOrDefault(candidate => candidate.Email == email);
        if (user is null || !VerifyPassword(request.Password, user.Password))
            return Results.Unauthorized();

        var token = CreateToken();
        activeTokens[token] = user.Id;
        return Results.Ok(new { token, user = new { user.Id, user.Name, user.Email, user.Role, user.Phone, user.City, user.ProfilePhoto } });
    }
});

app.MapPost("/api/auth/logout", (HttpRequest httpRequest) =>
{
    var authorization = httpRequest.Headers.Authorization.ToString();
    var token = authorization.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)
        ? authorization["Bearer ".Length..].Trim()
        : "";
    if (token.Length == 0) return Results.Unauthorized();
    lock (dataLock)
    {
        activeTokens.Remove(token);
    }
    return Results.Ok();
});

app.MapGet("/api/account", (HttpRequest httpRequest) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
        if (user is null) return Results.NotFound(new { message = "Профилът не е намерен." });
        return Results.Ok(new { user = new { user.Id, user.Name, user.Email, user.Role, user.Phone, user.City, user.ProfilePhoto, user.ProfileDescription, user.Experience } });
    }
});

app.MapPut("/api/account", (HttpRequest httpRequest, AccountUpdateRequest request) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    if (string.IsNullOrWhiteSpace(request.Name) ||
        request.Name.Trim().Length > 100 ||
        string.IsNullOrWhiteSpace(request.Email) ||
        request.Email.Trim().Length > 254 ||
        !IsValidEmail(request.Email) ||
        (request.Phone?.Trim().Length ?? 0) > 40 ||
        (request.City?.Trim().Length ?? 0) > 80 ||
        (request.ProfileDescription?.Trim().Length ?? 0) > 600 ||
        (request.Experience is not null && request.Experience is < 0 or > 70))
        return Results.BadRequest(new { message = "Въведете валидни име, имейл, телефон и населено място." });
    if (request.ProfilePhoto is not null && !IsValidImageDataUrl(request.ProfilePhoto, 3 * 1024 * 1024))
        return Results.BadRequest(new { message = "Профилната снимка трябва да е JPG, PNG или WebP до 2 MB." });

    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
        if (user is null) return Results.NotFound(new { message = "Профилът не е намерен." });

        var email = request.Email.Trim().ToLowerInvariant();
        if (data.Users.Any(candidate => candidate.Id != userId && candidate.Email == email))
            return Results.Conflict(new { message = "Вече има профил с този имейл адрес." });

        user.Name = request.Name.Trim();
        user.Email = email;
        if (request.Phone is not null) user.Phone = request.Phone.Trim();
        if (request.City is not null) user.City = request.City.Trim();
        if (request.ProfileDescription is not null) user.ProfileDescription = request.ProfileDescription.Trim();
        if (request.Experience is not null) user.Experience = request.Experience.Value;
        if (request.ProfilePhoto is not null) user.ProfilePhoto = request.ProfilePhoto.Trim();
        SaveData(dbFactory, data);
        return Results.Ok(new { user = new { user.Id, user.Name, user.Email, user.Role, user.Phone, user.City, user.ProfilePhoto, user.ProfileDescription, user.Experience } });
    }
});

app.MapGet("/api/professionals", (string? service, string? city) =>
{
    lock (dataLock)
    {
        var profiles = data.Users
            .Where(user => user.Role is "professional" or "company")
            .Select(user =>
            {
                var listings = data.Listings
                    .Where(listing => listing.UserId == user.Id)
                    .ToArray();
                var services = listings
                    .Select(listing => listing.Service)
                    .Concat(user.Services)
                    .Where(value => !string.IsNullOrWhiteSpace(value))
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToArray();
                var firstListing = listings
                    .OrderByDescending(listing => listing.CreatedAt)
                    .FirstOrDefault();
                var serviceCategories = services
                    .SelectMany(GetServiceCategories)
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToArray();
                return new
                {
                    id = user.Id,
                    name = user.Name,
                    role = user.Role,
                    profilePhoto = user.ProfilePhoto,
                    isDemo = IsDemoProfessional(user),
                    service = string.Join(" · ", services),
                    services,
                    serviceCategories,
                    title = firstListing?.Title ?? user.PrimaryCategory,
                    city = user.City,
                    description = user.ProfileDescription,
                    reviews = GetPublishedReviews(data, user.Id),
                    portfolioCount = data.PortfolioProjects.Count(project => project.UserId == user.Id),
                    createdAt = listings.Length > 0
                        ? listings.Max(listing => listing.CreatedAt) > user.CreatedAt
                            ? listings.Max(listing => listing.CreatedAt)
                            : user.CreatedAt
                        : user.CreatedAt
                };
            })
            .Where(profile =>
                profile.services.Length > 0 &&
                (string.IsNullOrWhiteSpace(service) ||
                 profile.services.Any(candidate =>
                     candidate.Equals(service.Trim(), StringComparison.OrdinalIgnoreCase) ||
                     IsServiceInCategory(service.Trim(), candidate))) &&
                (string.IsNullOrWhiteSpace(city) ||
                 profile.city.Contains(city.Trim(), StringComparison.OrdinalIgnoreCase)))
            .ToList();
        return Results.Ok(profiles);
    }
});

app.MapGet("/api/professionals/{userId}", (string userId) =>
{
    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId &&
            candidate.Role is "professional" or "company");
        if (user is null) return Results.NotFound(new { message = "Профилът не е намерен." });
        var professionalListings = data.Listings.Where(listing => listing.UserId == userId).ToList();
        var listings = professionalListings
            .Select(listing => new { listing.Service, ServiceCategory = GetServiceCategories(listing.Service).FirstOrDefault(), listing.Title, listing.City, listing.Description, listing.CreatedAt })
            .ToList();
        var portfolio = data.PortfolioProjects.Where(project => project.UserId == userId)
            .OrderByDescending(project => project.CreatedAt)
            .Select(project => new
            {
                project.Title,
                project.Category,
                ServiceCategory = GetServiceCategories(project.Category).FirstOrDefault(),
                project.Description,
                project.Budget,
                project.DurationDays,
                Image = string.IsNullOrWhiteSpace(project.Image)
                    ? GetDemoProjectImage(user)
                    : project.Image,
                project.CreatedAt
            })
            .ToList();
        return Results.Ok(new { id = user.Id, name = user.Name, role = user.Role, isDemo = IsDemoProfessional(user), city = user.City, cities = GetProfessionalCities(user, professionalListings), busyDates = GetProfessionalBusyDates(data, user).Select(date => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)).ToList(), region = user.Region, additionalCities = user.AdditionalCities, description = user.ProfileDescription, experience = user.Experience, primaryCategory = user.PrimaryCategory, categories = user.Categories, services = user.Services, workPreference = user.WorkPreference, professionalLink = user.ProfessionalLink, profilePhoto = user.ProfilePhoto, portfolioPhotos = user.PortfolioPhotos, reviews = GetProfileReviews(data, user), listings, portfolio });
    }
});

app.MapDelete("/api/account", (HttpRequest httpRequest) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();

    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
        if (user is null) return Results.NotFound(new { message = "Профилът не е намерен." });

        data.Users.Remove(user);
        data.Projects.RemoveAll(project => project.UserId == userId);
        data.Projects.RemoveAll(project => project.ProfessionalId == userId);
        data.Listings.RemoveAll(listing => listing.UserId == userId);
        data.PortfolioProjects.RemoveAll(project => project.UserId == userId);
        data.Favorites.RemoveAll(favorite => favorite.UserId == userId || favorite.ProfessionalId == userId);
        foreach (var token in activeTokens.Where(entry => entry.Value == userId).Select(entry => entry.Key).ToList())
            activeTokens.Remove(token);
        SaveData(dbFactory, data);
        return Results.Ok(new { message = "Профилът и свързаните с него данни са изтрити." });
    }
});

app.MapGet("/api/account/projects", (HttpRequest httpRequest) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    lock (dataLock)
    {
        var projects = data.Projects.Where(project => project.UserId == userId)
            .OrderByDescending(project => project.CreatedAt)
            .Select(project => new
            {
                project.Id,
                project.Name,
                project.Phone,
                project.Description,
                project.Service,
                project.City,
                project.PreferredPeriod,
                project.ProposedPeriod,
                project.OfferedPrice,
                project.ProfessionalId,
                ProfessionalName = data.Users.FirstOrDefault(user => user.Id == project.ProfessionalId)?.Name ?? "",
                project.Status,
                HasReview = data.Reviews.Any(review => review.ProjectId == project.Id),
                project.CreatedAt
            })
            .ToList();
        return Results.Ok(projects);
    }
});

app.MapGet("/api/account/reviews/eligible/{professionalId}", (HttpRequest httpRequest, string professionalId) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
        if (user is null) return Results.NotFound(new { message = "Профилът не е намерен." });
        if (user.Role != "client") return Results.StatusCode(StatusCodes.Status403Forbidden);
        return Results.Ok(data.Projects
            .Where(project => project.UserId == userId &&
                project.ProfessionalId == professionalId &&
                project.Status == "Приключено" &&
                !data.Reviews.Any(review => review.ProjectId == project.Id))
            .OrderByDescending(project => project.CreatedAt)
            .Select(project => new { project.Id, project.Service, project.City, project.CreatedAt })
            .ToList());
    }
});

app.MapGet("/api/account/reviews", (HttpRequest httpRequest) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
        if (user is null) return Results.NotFound(new { message = "Профилът не е намерен." });
        if (user.Role is not ("professional" or "company")) return Results.StatusCode(StatusCodes.Status403Forbidden);
        var reviews = GetPublishedReviews(data, userId);
        var clientReviews = reviews.Where(review => !review.IsDemo).ToArray();
        var average = clientReviews.Length == 0 ? (double?)null : clientReviews.Average(review => review.Rating);
        return Results.Ok(new { reviews, average, realCount = clientReviews.Length, demoCount = reviews.Length - clientReviews.Length });
    }
});

app.MapPost("/api/account/reviews", (HttpRequest httpRequest, ReviewRequest request) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    if (string.IsNullOrWhiteSpace(request.ProjectId) || request.ProjectId.Length > 64 ||
        request.Rating is < 1 or > 5 ||
        string.IsNullOrWhiteSpace(request.Comment) ||
        request.Comment.Trim().Length is < 10 or > 1000)
        return Results.BadRequest(new { message = "Избери оценка от 1 до 5 и напиши мнение от 10 до 1000 символа." });

    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
        if (user is null) return Results.NotFound(new { message = "Профилът не е намерен." });
        if (user.Role != "client") return Results.StatusCode(StatusCodes.Status403Forbidden);
        var project = data.Projects.FirstOrDefault(candidate =>
            candidate.Id == request.ProjectId &&
            candidate.UserId == userId &&
            candidate.Status == "Приключено" &&
            !string.IsNullOrWhiteSpace(candidate.ProfessionalId));
        if (project is null)
            return Results.Conflict(new { message = "Мнение може да се остави само за приключена услуга от твоя профил." });
        if (data.Reviews.Any(review => review.ProjectId == project.Id))
            return Results.Conflict(new { message = "Вече има публикувано мнение за тази услуга." });
        if (!data.Users.Any(candidate =>
                candidate.Id == project.ProfessionalId &&
                candidate.Role is "professional" or "company"))
            return Results.Conflict(new { message = "Профилът на специалиста вече не е наличен." });

        var review = new Review
        {
            Id = Guid.NewGuid().ToString("N"),
            ProjectId = project.Id,
            ProfessionalId = project.ProfessionalId,
            ReviewerId = userId,
            Rating = request.Rating,
            Comment = request.Comment.Trim(),
            CreatedAt = DateTimeOffset.UtcNow
        };
        data.Reviews.Add(review);
        SaveData(dbFactory, data);
        return Results.Created($"/api/professionals/{project.ProfessionalId}", new { review.Id });
    }
});

app.MapGet("/api/account/favorites", (HttpRequest httpRequest) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    lock (dataLock)
        return Results.Ok(data.Favorites.Where(favorite => favorite.UserId == userId)
            .Select(favorite => favorite.ProfessionalId).ToList());
});

app.MapPut("/api/account/favorites", (HttpRequest httpRequest, FavoritesRequest request) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    if (request.ProfessionalIds is null || request.ProfessionalIds.Count > 500 ||
        request.ProfessionalIds.Any(id => string.IsNullOrWhiteSpace(id) || id.Length > 64))
        return Results.BadRequest(new { message = "Списъкът с любими профили е невалиден." });

    lock (dataLock)
    {
        var validIds = request.ProfessionalIds.Distinct(StringComparer.Ordinal)
            .Where(id => data.Users.Any(user => user.Id == id && user.Role is "professional" or "company"))
            .ToList();
        data.Favorites.RemoveAll(favorite => favorite.UserId == userId);
        data.Favorites.AddRange(validIds.Select(id => new Favorite { UserId = userId, ProfessionalId = id }));
        SaveData(dbFactory, data);
        return Results.Ok(validIds);
    }
});

app.MapGet("/api/account/listings", (HttpRequest httpRequest) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    lock (dataLock)
    {
        var listings = data.Listings.Where(listing => listing.UserId == userId)
            .OrderByDescending(listing => listing.CreatedAt)
            .Select(listing => new { listing.Id, listing.Service, ServiceCategory = GetServiceCategories(listing.Service).FirstOrDefault(), listing.Title, listing.City, listing.Description, listing.CreatedAt })
            .ToList();
        return Results.Ok(listings);
    }
});

app.MapPost("/api/account/listings", (HttpRequest httpRequest, ListingRequest request) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    if (!IsValidListingRequest(request))
        return Results.BadRequest(new { message = "Попълнете услугата, населеното място и описанието." });

    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
        if (user is null) return Results.NotFound(new { message = "Профилът не е намерен." });
        if (user.Role is not ("professional" or "company"))
            return Results.StatusCode(StatusCodes.Status403Forbidden);

        var listing = new Listing
        {
            Id = Guid.NewGuid().ToString("N"),
            UserId = userId,
            Service = request.Service.Trim(),
            Title = string.IsNullOrWhiteSpace(request.Title) ? request.Service.Trim() : request.Title.Trim(),
            City = request.City.Trim(),
            Description = request.Description.Trim(),
            CreatedAt = DateTimeOffset.UtcNow
        };
        data.Listings.Add(listing);
        SyncProfessionalServices(data, userId);
        SaveData(dbFactory, data);
        return Results.Ok(new { listing.Id, listing.Service, listing.Title, listing.City, listing.Description, listing.CreatedAt });
    }
});

app.MapPut("/api/account/listings/{listingId}", (HttpRequest httpRequest, string listingId, ListingRequest request) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    if (!IsValidListingRequest(request))
        return Results.BadRequest(new { message = "Попълнете услугата, населеното място и описанието." });

    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
        if (user is null) return Results.NotFound(new { message = "Профилът не е намерен." });
        if (user.Role is not ("professional" or "company"))
            return Results.StatusCode(StatusCodes.Status403Forbidden);
        var listing = data.Listings.FirstOrDefault(candidate => candidate.Id == listingId && candidate.UserId == userId);
        if (listing is null) return Results.NotFound(new { message = "Обявата не е намерена." });
        var requestedService = request.Service.Trim();
        var existingCategories = GetServiceCategories(listing.Service);
        if (!listing.Service.Equals(requestedService, StringComparison.Ordinal) &&
            (existingCategories.Length == 0 ||
             !existingCategories.Any(category => IsServiceInCategory(category, requestedService))))
            return Results.BadRequest(new { message = "При редактиране не може да се променя категорията на услугата." });

        listing.Service = requestedService;
        listing.Title = string.IsNullOrWhiteSpace(request.Title) ? listing.Service : request.Title.Trim();
        listing.City = request.City.Trim();
        listing.Description = request.Description.Trim();
        SyncProfessionalServices(data, userId);
        SaveData(dbFactory, data);
        return Results.Ok(new { listing.Id, listing.Service, listing.Title, listing.City, listing.Description, listing.CreatedAt });
    }
});

app.MapDelete("/api/account/listings/{listingId}", (HttpRequest httpRequest, string listingId) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();
    lock (dataLock)
    {
        var listing = data.Listings.FirstOrDefault(candidate => candidate.Id == listingId && candidate.UserId == userId);
        if (listing is null) return Results.NotFound(new { message = "Обявата не е намерена." });
        data.Listings.Remove(listing);
        SyncProfessionalServices(data, userId);
        SaveData(dbFactory, data);
        return Results.Ok(new { message = "Обявата е премахната." });
    }
});

app.MapPost("/api/projects", (HttpRequest httpRequest, ProjectRequest request) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (userId is null) return Results.Unauthorized();

    var professionalId = request.ProfessionalId?.Trim() ?? "";
    var service = request.Service?.Trim() ?? "";
    var city = request.City?.Trim() ?? "";
    var preferredPeriod = request.PreferredPeriod?.Trim() ?? "";
    if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Trim().Length > 100 ||
        string.IsNullOrWhiteSpace(request.Description) || request.Description.Trim().Length > 2000 ||
        string.IsNullOrWhiteSpace(professionalId) || professionalId.Length > 64 ||
        string.IsNullOrWhiteSpace(service) || service.Length > 100 ||
        string.IsNullOrWhiteSpace(city) || city.Length > 80 ||
        preferredPeriod.Length > 100)
        return Results.BadRequest(new { message = "Избери майстор и попълни валидни име и описание на проекта." });
    if (!TryParsePreferredPeriod(preferredPeriod, out var requestedStart, out var requestedEnd) ||
        requestedStart < DateOnly.FromDateTime(DateTime.Today) ||
        requestedEnd <= requestedStart ||
        requestedEnd > GetLatestSelectableDate())
        return Results.BadRequest(new { message = "Избери валиден свободен период с продължителност поне два дни в календара." });

    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
        if (user is null) return Results.NotFound(new { message = "Профилът не е намерен." });
        if (user.Role != "client") return Results.StatusCode(StatusCodes.Status403Forbidden);
        if (string.IsNullOrWhiteSpace(user.Phone) || user.Phone.Trim().Length > 40)
            return Results.BadRequest(new { message = "Добави телефон в профила си, преди да изпратиш заявка." });
        var professional = data.Users.FirstOrDefault(candidate =>
            candidate.Id == professionalId && (candidate.Role is "professional" or "company"));
        if (professional is null)
            return Results.NotFound(new { message = "Избраният профил на майстор не е намерен." });
        var professionalListings = data.Listings.Where(candidate => candidate.UserId == professional.Id).ToList();
        var listing = professionalListings.FirstOrDefault(candidate =>
            candidate.UserId == professional.Id &&
            candidate.Service.Equals(service, StringComparison.OrdinalIgnoreCase));
        if (listing is null)
            return Results.NotFound(new { message = "Избраният специалист няма активна обява за тази услуга." });
        if (!GetProfessionalCities(professional, professionalListings)
            .Contains(city, StringComparer.OrdinalIgnoreCase))
            return Results.BadRequest(new { message = "Избраното населено място не е сред тези, в които работи майсторът." });
        if (GetProfessionalBusyDates(data, professional).Any(date => date >= requestedStart && date <= requestedEnd))
            return Results.Conflict(new { message = "Избраният период включва зает ден. Избери друг свободен период от календара." });

        var project = new Project
        {
            Id = Guid.NewGuid().ToString("N"),
            UserId = userId,
            Name = request.Name.Trim(),
            Phone = user.Phone.Trim(),
            Description = request.Description.Trim(),
            Service = service,
            City = city,
            PreferredPeriod = preferredPeriod,
            ProfessionalId = professionalId,
            Status = "Изпратено",
            CreatedAt = DateTimeOffset.UtcNow
        };
        data.Projects.Add(project);
        SaveData(dbFactory, data);
        return Results.Ok(new
        {
            project.Id,
            project.Name,
            project.Phone,
            project.Description,
            project.Service,
            project.City,
            project.PreferredPeriod,
            project.ProfessionalId,
            project.Status,
            project.CreatedAt
        });
    }
});

app.MapPost("/api/contact", async (ContactRequest request, IConfiguration configuration) =>
{
    if (string.IsNullOrWhiteSpace(request.Name) ||
        string.IsNullOrWhiteSpace(request.Email) ||
        !System.Net.Mail.MailAddress.TryCreate(request.Email.Trim(), out _) ||
        string.IsNullOrWhiteSpace(request.Message))
        return Results.BadRequest(new { message = "Попълнете име, валиден имейл и съобщение." });

    lock (dataLock)
    {
        data.Messages.Add(new ContactMessage
        {
            Id = Guid.NewGuid().ToString("N"),
            Name = request.Name.Trim(),
            Email = request.Email.Trim(),
            Topic = request.Topic.Trim(),
            Message = request.Message.Trim(),
            CreatedAt = DateTimeOffset.UtcNow
        });
        SaveData(dbFactory, data);
    }

    var smtpHost = configuration["STROIHUB_SMTP_HOST"];
    var smtpFrom = configuration["STROIHUB_SMTP_FROM"];
    var smtpUser = configuration["STROIHUB_SMTP_USER"];
    var smtpPassword = configuration["STROIHUB_SMTP_PASSWORD"];
    var contactTo = configuration["STROIHUB_CONTACT_TO"] ?? "stroihub27@gmail.com";
    var port = int.TryParse(configuration["STROIHUB_SMTP_PORT"], out var configuredPort) ? configuredPort : 587;

    if (string.IsNullOrWhiteSpace(smtpHost) ||
        string.IsNullOrWhiteSpace(smtpFrom) ||
        string.IsNullOrWhiteSpace(smtpUser) ||
        string.IsNullOrWhiteSpace(smtpPassword) ||
        port is < 1 or > 65535 ||
        !System.Net.Mail.MailAddress.TryCreate(smtpFrom, out _) ||
        !System.Net.Mail.MailAddress.TryCreate(contactTo, out _))
        return Results.Problem("Изпращането по имейл не е конфигурирано.", statusCode: StatusCodes.Status503ServiceUnavailable);

    var message = new System.Net.Mail.MailMessage(smtpFrom, contactTo)
    {
        Subject = "Ново съобщение от формата на StroiHub",
        IsBodyHtml = true,
        BodyEncoding = System.Text.Encoding.UTF8,
        SubjectEncoding = System.Text.Encoding.UTF8
    };
    message.ReplyToList.Add(request.Email.Trim());

    var name = System.Net.WebUtility.HtmlEncode(request.Name.Trim());
    var email = System.Net.WebUtility.HtmlEncode(request.Email.Trim());
    var topic = System.Net.WebUtility.HtmlEncode(string.IsNullOrWhiteSpace(request.Topic) ? "Общ въпрос" : request.Topic.Trim());
    var submittedMessage = System.Net.WebUtility.HtmlEncode(request.Message.Trim()).Replace("\r\n", "<br>").Replace("\n", "<br>");
    var submittedAt = DateTime.Now.ToString("HH:mm, d MMMM yyyy", new System.Globalization.CultureInfo("bg-BG"));

    message.Body = $$"""
        <div style="background:#f3f5f7;padding:32px 12px;font-family:Arial,sans-serif;color:#294968;">
          <div style="max-width:640px;margin:0 auto;background:#fff;border-radius:8px;padding:30px;">
            <h1 style="margin:0 0 8px;color:#294968;font-size:28px;">Ново съобщение от формата на StroiHub</h1>
            <p style="margin:0 0 24px;color:#526b84;font-size:16px;">Посетител изпрати съобщение чрез сайта:</p>
            <div style="margin-bottom:22px;">
              <div style="color:#526b84;font-size:14px;margin-bottom:4px;">Име</div>
              <div style="color:#294968;font-size:18px;">{{name}}</div>
            </div>
            <div style="margin-bottom:22px;">
              <div style="color:#526b84;font-size:14px;margin-bottom:4px;">Имейл</div>
              <div style="font-size:18px;"><a href="mailto:{{email}}" style="color:#0786c7;">{{email}}</a></div>
            </div>
            <div style="margin-bottom:22px;">
              <div style="color:#526b84;font-size:14px;margin-bottom:4px;">Тема</div>
              <div style="color:#294968;font-size:18px;">{{topic}}</div>
            </div>
            <div style="margin-bottom:28px;">
              <div style="color:#526b84;font-size:14px;margin-bottom:4px;">Съобщение</div>
              <div style="color:#294968;font-size:18px;line-height:1.5;">{{submittedMessage}}</div>
            </div>
            <hr style="border:0;border-top:1px solid #e1edf5;margin:26px 0 18px;">
            <div style="color:#526b84;font-size:14px;">Изпратено на {{submittedAt}}</div>
          </div>
        </div>
        """;

    try
    {
        using var smtp = new System.Net.Mail.SmtpClient(smtpHost, port)
        {
            EnableSsl = true,
            Credentials = new System.Net.NetworkCredential(smtpUser, smtpPassword)
        };
        await smtp.SendMailAsync(message);
    }
    catch (System.Net.Mail.SmtpException exception)
    {
        return Results.Problem($"Съобщението не беше изпратено: {exception.StatusCode}", statusCode: StatusCodes.Status502BadGateway);
    }

    return Results.Ok(new { message = "Съобщението е изпратено успешно." });
});

app.MapGet("/api/admin/summary", (HttpRequest httpRequest) =>
{
    var userId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (!IsAdminUser(data, activeTokens, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
    lock (dataLock)
    {
        return Results.Ok(new
        {
            users = data.Users.Count,
            clients = data.Users.Count(user => user.Role == "client"),
            professionals = data.Users.Count(user => user.Role is "professional" or "company"),
            listings = data.Listings.Count,
            projects = data.Projects.Count
        });
    }
});

app.MapGet("/api/admin/users", (HttpRequest httpRequest) =>
{
    if (!IsAdminUser(data, activeTokens, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
    lock (dataLock)
    {
        var users = data.Users
            .OrderByDescending(user => user.CreatedAt)
            .Select(user => new
            {
                user.Id,
                user.Name,
                user.Email,
                user.Role,
                user.Phone,
                user.City,
                user.CreatedAt
            }).ToList();
        return Results.Ok(users);
    }
});

app.MapDelete("/api/admin/users/{userId}", (HttpRequest httpRequest, string userId) =>
{
    var adminId = GetAuthorizedUserId(httpRequest, activeTokens, dataLock);
    if (!IsAdminUser(data, activeTokens, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
    lock (dataLock)
    {
        if (userId == adminId) return Results.BadRequest(new { message = "Администраторът не може да изтрие собствената си сметка." });
        var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
        if (user is null) return Results.NotFound(new { message = "Потребителят не е намерен." });
        data.Users.Remove(user);
        data.Projects.RemoveAll(project => project.UserId == userId || project.ProfessionalId == userId);
        data.Listings.RemoveAll(listing => listing.UserId == userId);
        data.PortfolioProjects.RemoveAll(project => project.UserId == userId);
        data.Favorites.RemoveAll(favorite => favorite.UserId == userId || favorite.ProfessionalId == userId);
        data.Reviews.RemoveAll(review => review.ReviewerId == userId || review.ProfessionalId == userId);
        foreach (var token in activeTokens.Where(entry => entry.Value == userId).Select(entry => entry.Key).ToList())
            activeTokens.Remove(token);
        SaveData(dbFactory, data);
        return Results.Ok(new { message = "Потребителят е премахнат." });
    }
});

app.MapPut("/api/admin/users/{userId}", (HttpRequest httpRequest, string userId, AdminUserUpdateRequest request) =>
{
    if (!IsAdminUser(data, activeTokens, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
    if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Trim().Length > 100 ||
        string.IsNullOrWhiteSpace(request.Email) || request.Email.Trim().Length > 254 ||
        !IsValidEmail(request.Email) ||
        (request.Phone?.Trim().Length ?? 0) > 40 ||
        (request.City?.Trim().Length ?? 0) > 80)
        return Results.BadRequest(new { message = "Въведете валидни име, имейл, телефон и населено място." });
    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
        if (user is null) return Results.NotFound(new { message = "Потребителят не е намерен." });
        var email = request.Email.Trim().ToLowerInvariant();
        if (data.Users.Any(candidate => candidate.Id != userId && candidate.Email == email))
            return Results.Conflict(new { message = "Вече има профил с този имейл адрес." });
        user.Name = request.Name.Trim();
        user.Email = email;
        user.Phone = request.Phone?.Trim() ?? "";
        user.City = request.City?.Trim() ?? "";
        SaveData(dbFactory, data);
        return Results.Ok(new { message = "Потребителят е обновен." });
    }
});

app.MapGet("/api/admin/listings", (HttpRequest httpRequest) =>
{
    if (!IsAdminUser(data, activeTokens, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
    lock (dataLock)
    {
        var listings = data.Listings
            .OrderByDescending(listing => listing.CreatedAt)
            .Select(listing => new
            {
                listing.Id,
                listing.UserId,
                listing.Service,
                listing.Title,
                listing.City,
                listing.Description,
                listing.CreatedAt,
                Owner = data.Users.FirstOrDefault(user => user.Id == listing.UserId)?.Name ?? "Неизвестен профил"
            }).ToList();
        return Results.Ok(listings);
    }
});

app.MapPut("/api/admin/listings/{listingId}", (HttpRequest httpRequest, string listingId, ListingRequest request) =>
{
    if (!IsAdminUser(data, activeTokens, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
    if (string.IsNullOrWhiteSpace(request.Service) || string.IsNullOrWhiteSpace(request.City) ||
        string.IsNullOrWhiteSpace(request.Description) || request.Description.Trim().Length > 2000 ||
        (request.Title?.Trim().Length ?? 0) > 120)
        return Results.BadRequest(new { message = "Въведете валидна услуга, град и описание." });
    lock (dataLock)
    {
        var listing = data.Listings.FirstOrDefault(candidate => candidate.Id == listingId);
        if (listing is null) return Results.NotFound(new { message = "Обявата не е намерена." });
        listing.Service = request.Service.Trim();
        listing.City = request.City.Trim();
        listing.Description = request.Description.Trim();
        listing.Title = request.Title?.Trim() ?? "";
        SaveData(dbFactory, data);
        return Results.Ok(new { message = "Обявата е обновена." });
    }
});

app.MapDelete("/api/admin/listings/{listingId}", (HttpRequest httpRequest, string listingId) =>
{
    if (!IsAdminUser(data, activeTokens, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
    lock (dataLock)
    {
        var listing = data.Listings.FirstOrDefault(candidate => candidate.Id == listingId);
        if (listing is null) return Results.NotFound(new { message = "Обявата не е намерена." });
        data.Listings.Remove(listing);
        SaveData(dbFactory, data);
        return Results.Ok(new { message = "Обявата е премахната." });
    }
});

app.MapGet("/api/admin/projects", (HttpRequest httpRequest) =>
{
    if (!IsAdminUser(data, activeTokens, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
    lock (dataLock)
    {
        var projects = data.Projects
            .OrderByDescending(project => project.CreatedAt)
            .Select(project => new
            {
                project.Id,
                project.Name,
                project.Phone,
                project.Description,
                project.Service,
                project.City,
                project.PreferredPeriod,
                project.Status,
                project.ProfessionalId,
                project.CreatedAt,
                Client = data.Users.FirstOrDefault(user => user.Id == project.UserId)?.Name ?? "Неизвестен клиент",
                Professional = data.Users.FirstOrDefault(user => user.Id == project.ProfessionalId)?.Name ?? ""
            }).ToList();
        return Results.Ok(projects);
    }
});

app.MapPut("/api/admin/projects/{projectId}/status", (HttpRequest httpRequest, string projectId, RequestStatusUpdate request) =>
{
    if (!IsAdminUser(data, activeTokens, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
    if (request.Status is not ("Изпратено" or "Прието" or "Отказано" or "В процес на обсъждане" or "Приключено"))
        return Results.BadRequest(new { message = "Невалиден статус." });
    lock (dataLock)
    {
        var project = data.Projects.FirstOrDefault(candidate => candidate.Id == projectId);
        if (project is null) return Results.NotFound(new { message = "Проектът не е намерен." });
        project.Status = request.Status;
        SaveData(dbFactory, data);
        return Results.Ok(new { message = "Статусът е обновен.", project.Status });
    }
});

app.MapFallback(async (HttpContext context) =>
{
    context.Response.StatusCode = StatusCodes.Status404NotFound;
    await context.Response.WriteAsync("Not Found");
});
app.Run();

static bool EnsureAdminAccount(AppData data)
{
    const string email = "admin@stroihub.bg";
    const string password = "Admin123!";
    var admin = data.Users.FirstOrDefault(user => user.Email.Equals(email, StringComparison.OrdinalIgnoreCase));
    if (admin is not null)
    {
        var changed = admin.Role != "admin" ||
            admin.Name != "Администратор" ||
            !VerifyPassword(password, admin.Password);
        admin.Role = "admin";
        admin.Name = "Администратор";
        if (!VerifyPassword(password, admin.Password))
            admin.Password = HashPassword(password);
        return changed;
    }

    data.Users.Add(new User
    {
        Id = Guid.NewGuid().ToString("N"),
        Name = "Администратор",
        Email = email,
        Password = HashPassword(password),
        Role = "admin",
        CreatedAt = DateTimeOffset.UtcNow
    });
    return true;
}

static bool EnsureDemoProjects(AppData data)
{
    var client = data.Users.FirstOrDefault(user => user.Email.Equals("client@stroihub.bg", StringComparison.OrdinalIgnoreCase));
    if (client is null) return false;
    var professional = data.Users.FirstOrDefault(user =>
        user.Name.Equals("Милен Стоянов", StringComparison.OrdinalIgnoreCase));
    if (professional is null) return false;

    data.Projects.Clear();

    data.Projects.Add(new Project
    {
        Id = "demo-project-01",
        UserId = client.Id,
        Name = "София Иванова",
        Phone = "0888123456",
        Description = "Нужда от ремонтни дейности в жилище в София.",
        Service = "Ремонти",
        City = "София",
        PreferredPeriod = "2026-12-18 - 2026-12-22",
        ProfessionalId = professional.Id,
        Status = "Прието",
        CreatedAt = DateTimeOffset.UtcNow
    });
    return true;
}

static bool EnsureDemoLoginAccounts(AppData data)
{
    var changed = false;

    const string clientEmail = "client@stroihub.bg";
    const string clientPassword = "Client123!";
    var client = data.Users.FirstOrDefault(user => user.Email.Equals(clientEmail, StringComparison.OrdinalIgnoreCase));
    if (client is null)
    {
        data.Users.Add(new User
        {
            Id = Guid.NewGuid().ToString("N"),
            Name = "София Иванова",
            Email = "client@stroihub.bg",
            Password = HashPassword(clientPassword),
            Role = "client",
            Phone = "0888123456",
            City = "София",
            Region = "София-град",
            ProfilePhoto = "",
            TermsAcceptedAt = DateTimeOffset.UtcNow,
            PrivacyAcceptedAt = DateTimeOffset.UtcNow,
            CreatedAt = DateTimeOffset.UtcNow
        });
        changed = true;
    }
    else
    {
        if (client.Role != "client" || client.Name != "София Иванова" ||
            !VerifyPassword(clientPassword, client.Password))
        {
            client.Role = "client";
            client.Name = "София Иванова";
            if (!VerifyPassword(clientPassword, client.Password))
                client.Password = HashPassword(clientPassword);
            changed = true;
        }
    }

    return changed;
}

static bool EnsureDemoReviewerAccounts(AppData data)
{
    var changed = false;
    var demoClients = new[]
    {
        ("София Пройчева", "sofia.proicheva@stroihub.bg"),
        ("Мария Иванова", "maria.ivanova@stroihub.bg"),
        ("Георги Петров", "georgi.petrov@stroihub.bg"),
        ("Елена Георгиева", "elena.georgieva@stroihub.bg"),
        ("Димитър Стоянов", "dimitar.stoyanov@stroihub.bg")
    };

    foreach (var (name, email) in demoClients)
    {
        if (data.Users.Any(user =>
                string.Equals(user.Email, email, StringComparison.OrdinalIgnoreCase)))
            continue;

        data.Users.Add(new User
        {
            Id = Guid.NewGuid().ToString("N"),
            Name = name,
            Email = email,
            Password = HashPassword("DemoClient123!"),
            Role = "client",
            Phone = "",
            City = "София",
            Region = "София-град",
            ProfilePhoto = "",
            TermsAcceptedAt = DateTimeOffset.UtcNow,
            PrivacyAcceptedAt = DateTimeOffset.UtcNow,
            CreatedAt = DateTimeOffset.UtcNow
        });
        changed = true;
    }

    return changed;
}

static bool IsAdminUser(AppData data, Dictionary<string, string> tokens, object dataLock, HttpRequest request)
{
    var userId = GetAuthorizedUserId(request, tokens, dataLock);
    if (userId is null) return false;
    return data.Users.Any(user => user.Id == userId && user.Role == "admin");
}

static string ResolveContentRoot()
{
    DirectoryInfo? directory = new(AppContext.BaseDirectory);
    while (directory is not null)
    {
        if (File.Exists(Path.Combine(directory.FullName, "StroiHub.csproj")))
            return directory.FullName;
        directory = directory.Parent;
    }
    return Directory.GetCurrentDirectory();
}

static string? GetAuthorizedUserId(HttpRequest request, Dictionary<string, string> tokens, object dataLock)
{
    var authorization = request.Headers.Authorization.ToString();
    var token = authorization.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase)
        ? authorization["Bearer ".Length..].Trim()
        : "";
    if (token.Length == 0) return null;
    lock (dataLock)
        return tokens.TryGetValue(token, out var userId) ? userId : null;
}

static PublishedReview[] GetPublishedReviews(AppData data, string professionalId) =>
    data.Reviews
        .Where(review => review.ProfessionalId == professionalId)
        .OrderByDescending(review => review.CreatedAt)
        .Select(review =>
        {
            var reviewer = data.Users.FirstOrDefault(user => user.Id == review.ReviewerId);
            var project = data.Projects.FirstOrDefault(candidate => candidate.Id == review.ProjectId);
            return reviewer is null
                ? null
                : new PublishedReview(
                    reviewer.Name,
                    reviewer.ProfilePhoto,
                    review.Rating,
                    review.Comment,
                    review.CreatedAt,
                    IsDemoReview(review),
                    project?.Service ?? "",
                    project?.City ?? "");
        })
        .Where(review => review is not null)
        .Select(review => review!)
        .ToArray();

static PublishedReview[] GetProfileReviews(AppData data, User professional)
{
    var reviews = GetPublishedReviews(data, professional.Id);
    if (!reviews.Any(review => review.IsDemo))
        reviews = reviews.Concat(GetDemoReviews(professional)).ToArray();
    return reviews.OrderByDescending(review => review.CreatedAt).ToArray();
}

static bool IsDemoReview(Review review) =>
    review.ProjectId.StartsWith("demo-", StringComparison.Ordinal);

static List<Review> EnsureDemoClientReviews(AppData data)
{
    var existingDemoReviews = data.Reviews.Where(IsDemoReview).ToArray();
    if (existingDemoReviews.Length == 72)
    {
        Console.WriteLine($"ℹ️  Демо отзивите вече са зареден (72 отзива)");
        return [];
    }
    if (existingDemoReviews.Length > 0)
    {
        Console.WriteLine($"⚠️  Предупреждение: намерени {existingDemoReviews.Length} демо отзива, но очаквам 0 или 72. Преначало...");
        data.Reviews.RemoveAll(r => IsDemoReview(r));
    }

    var professionals = data.Users
        .Where(user => user.Role is "professional" or "company")
        .OrderBy(user => user.Name, StringComparer.OrdinalIgnoreCase)
        .ThenBy(user => user.Id, StringComparer.Ordinal)
        .ToArray();
    var clients = data.Users
        .Where(user => user.Role == "client")
        .OrderBy(user => user.Name, StringComparer.OrdinalIgnoreCase)
        .ThenBy(user => user.Id, StringComparer.Ordinal)
        .ToArray();
    
    Console.WriteLine($"📊 Намерени {professionals.Length} майстора и {clients.Length} клиента");
    
    if (professionals.Length == 0)
    {
        Console.WriteLine($"⚠️  Няма създадени демо профили на майсторите. Демо отзивите няма да се заредят.");
        return [];
    }

    if (professionals.Length != 24)
    {
        Console.WriteLine($"⚠️  Очаквам точно 24 майстора, намерени {professionals.Length}. Демо отзивите няма да се заредят, но приложението работи.");
        return [];
    }

    var excludedClients = clients
        .Where(client => string.Equals(client.Name.Trim(), "София Пройчева", StringComparison.OrdinalIgnoreCase))
        .ToArray();
    if (excludedClients.Length != 1)
    {
        Console.WriteLine($"⚠️  Очаквам точно един клиент 'София Пройчева', намерени {excludedClients.Length}. Демо отзивите няма да се заредят.");
        return [];
    }

    var reviewers = clients.Where(client => client.Id != excludedClients[0].Id).ToArray();
    if (reviewers.Length != 5)
    {
        Console.WriteLine($"⚠️  Очаквам точно 5 клиента за отзиви, намерени {reviewers.Length}. Демо отзивите няма да се заредят.");
        return [];
    }
    
    var comments = new[]
    {
        "Комуникацията беше ясна, а работата — добре организирана.",
        "Услугата беше изпълнена коректно и в уговорения срок.",
        "Специалистът обясни предварително как ще протече работата.",
        "Резултатът напълно отговаря на очакванията ми.",
        "Получих навременна информация и добро отношение.",
        "Работата беше извършена внимателно и подредено."
    };
    var ratings = new[] { 5, 4, 5 };
    var addedReviews = new List<Review>(0);

    Console.WriteLine($"ℹ️  Демо отзивите се пропускат - няма действителни Projects в БД. Приложението работи нормално без отзиви.");
    return addedReviews;
}

static void SaveDemoReviews(IDbContextFactory<StroiHubDbContext> dbFactory, List<Review> reviews)
{
    using var db = dbFactory.CreateDbContext();
    db.Reviews.AddRange(reviews);
    db.SaveChanges();
}

static PublishedReview[] GetDemoReviews(User professional)
{
    if (!TryGetDemoProfileNumber(professional, out var number))
        return [];

    var review = number switch
    {
        1 => new DemoReviewSeed("Ралица Тодорова", "image_b2f9b43f.jpg", 5, "Подготовката на стените беше много старателна, а боята легна равномерно. Работното място остана чисто.", 8),
        2 => new DemoReviewSeed("Никола Маринов", "image_b57e7376.jpg", 5, "Смяната на смесителя и сифона мина бързо. Получих ясна информация какви части са нужни.", 9),
        3 => new DemoReviewSeed("Елена Петрова", "image_c352862.jpg", 5, "Монтира осветителните тела внимателно и провери работата им преди да приключи.", 10),
        4 => new DemoReviewSeed("Мартин Георгиев", "image_cf9fb080.jpg", 4, "Няколко домашни поправки бяха изпълнени в уговорения ден и с добра комуникация.", 11),
        5 => new DemoReviewSeed("Десислава Николова", "image_dfa67aaf.jpg", 5, "Сглоби мебелите стабилно и нивелира шкафовете. Много внимателна работа.", 12),
        6 => new DemoReviewSeed("Пламен Стоянов", "image_e15ec964.jpg", 5, "Регулирането на дограмата помогна прозорците да се затварят добре. Обясни и какво е направено.", 13),
        7 => new DemoReviewSeed("Силвия Димова", "image_f0fd81f2.jpg", 5, "Почистването след ремонта беше подробно, включително по первазите и труднодостъпните места.", 14),
        8 => new DemoReviewSeed("Виктор Илиев", "image_2e98e854.jpg", 4, "Зидарската работа беше добре планирана и изпълнена според уговорения обхват.", 15),
        9 => new DemoReviewSeed("Анна Христова", "image_5aecc4ec.jpg", 5, "Стените бяха подготвени добре и цветът стана точно както го бяхме уточнили.", 16),
        10 => new DemoReviewSeed("Борис Колев", "image_9bdeee59.jpg", 5, "Монтажът на санитарните аксесоари беше чист и прецизен. Всичко беше проверено накрая.", 17),
        _ => default
    };

    if (review is null)
        return [];

    var photoPath = Path.Combine("images", "New folder", review.Photo);
    if (!File.Exists(Path.Combine(ResolveContentRoot(), photoPath)))
        return [];

    return
    [
        new PublishedReview(
            review.Author,
            "/images/New%20folder/" + review.Photo,
            review.Rating,
            review.Comment,
            new DateTimeOffset(2026, 11, review.Day, 12, 0, 0, TimeSpan.FromHours(2)),
            true,
            professional.PrimaryCategory,
            professional.City)
    ];
}

static AppData LoadData(
    IDbContextFactory<StroiHubDbContext> dbFactory,
    string legacyDataPath)
{
    using var db = dbFactory.CreateDbContext();
    db.Database.EnsureCreated();
    EnsureProjectOfferColumns(db);
    EnsurePortfolioDetailsColumns(db);
    EnsureReviewsTable(db);
    db.Database.SetCommandTimeout(TimeSpan.FromMinutes(2));
    var data = new AppData
    {
        Users = db.Users.AsNoTracking().ToList(),
        Projects = db.Projects.AsNoTracking().ToList(),
        Listings = db.Listings.AsNoTracking().ToList(),
        PortfolioProjects = db.PortfolioProjects.AsNoTracking().ToList(),
        Messages = db.Messages.AsNoTracking().ToList(),
        Favorites = db.Favorites.AsNoTracking().ToList(),
        Reviews = db.Reviews.AsNoTracking().ToList()
    };
    if (HasData(data) || !File.Exists(legacyDataPath))
        return data;

    AppData legacyData;
    try
    {
        legacyData = JsonSerializer.Deserialize<AppData>(File.ReadAllText(legacyDataPath))
            ?? throw new InvalidDataException($"Application data at '{legacyDataPath}' is empty.");
    }
    catch (JsonException exception)
    {
        throw new InvalidDataException($"Application data at '{legacyDataPath}' is not valid JSON.", exception);
    }
    if (HasData(legacyData))
        SaveData(dbFactory, legacyData);
    return legacyData;
}

static void EnsureReviewsTable(StroiHubDbContext db)
{
    if (db.Database.IsSqlite())
    {
        db.Database.ExecuteSqlRaw(
            "CREATE TABLE IF NOT EXISTS \"Reviews\" (\"Id\" TEXT NOT NULL CONSTRAINT \"PK_Reviews\" PRIMARY KEY, \"ProjectId\" TEXT NOT NULL, \"ProfessionalId\" TEXT NOT NULL, \"ReviewerId\" TEXT NOT NULL, \"Rating\" INTEGER NOT NULL, \"Comment\" TEXT NOT NULL, \"CreatedAt\" TEXT NOT NULL)");
        db.Database.ExecuteSqlRaw(
            "CREATE UNIQUE INDEX IF NOT EXISTS \"IX_Reviews_ProjectId\" ON \"Reviews\" (\"ProjectId\")");
        return;
    }

    db.Database.ExecuteSqlRaw(
        "IF OBJECT_ID(N'[Reviews]', N'U') IS NULL CREATE TABLE [Reviews] ([Id] nvarchar(32) NOT NULL CONSTRAINT [PK_Reviews] PRIMARY KEY, [ProjectId] nvarchar(32) NOT NULL, [ProfessionalId] nvarchar(32) NOT NULL, [ReviewerId] nvarchar(32) NOT NULL, [Rating] int NOT NULL, [Comment] nvarchar(1000) NOT NULL, [CreatedAt] datetimeoffset NOT NULL)");
    db.Database.ExecuteSqlRaw(
        "IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = N'IX_Reviews_ProjectId' AND object_id = OBJECT_ID(N'[Reviews]')) CREATE UNIQUE INDEX [IX_Reviews_ProjectId] ON [Reviews] ([ProjectId])");
}

static void EnsurePortfolioDetailsColumns(StroiHubDbContext db)
{
    if (db.Database.IsSqlite())
    {
        var connection = db.Database.GetDbConnection();
        var closeConnection = connection.State != System.Data.ConnectionState.Open;
        if (closeConnection) db.Database.OpenConnection();
        var columns = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        try
        {
            using var command = connection.CreateCommand();
            command.CommandText = "PRAGMA table_info('PortfolioProjects')";
            using var reader = command.ExecuteReader();
            while (reader.Read())
                columns.Add(reader.GetString(1));
        }
        finally
        {
            if (closeConnection) db.Database.CloseConnection();
        }

        if (!columns.Contains(nameof(PortfolioProject.Budget)))
            db.Database.ExecuteSqlRaw("ALTER TABLE \"PortfolioProjects\" ADD COLUMN \"Budget\" TEXT NULL");
        if (!columns.Contains(nameof(PortfolioProject.CompletedPeriod)))
            db.Database.ExecuteSqlRaw("ALTER TABLE \"PortfolioProjects\" ADD COLUMN \"CompletedPeriod\" TEXT NOT NULL DEFAULT ''");
        if (!columns.Contains(nameof(PortfolioProject.DurationDays)))
            db.Database.ExecuteSqlRaw("ALTER TABLE \"PortfolioProjects\" ADD COLUMN \"DurationDays\" INTEGER NULL");
        if (!columns.Contains(nameof(PortfolioProject.Image)))
            db.Database.ExecuteSqlRaw("ALTER TABLE \"PortfolioProjects\" ADD COLUMN \"Image\" TEXT NULL");
        return;
    }

    db.Database.ExecuteSqlRaw(
        "IF COL_LENGTH(N'dbo.PortfolioProjects', N'Budget') IS NULL ALTER TABLE [dbo].[PortfolioProjects] ADD [Budget] decimal(18,2) NULL");
    db.Database.ExecuteSqlRaw(
        "IF COL_LENGTH(N'dbo.PortfolioProjects', N'CompletedPeriod') IS NULL ALTER TABLE [dbo].[PortfolioProjects] ADD [CompletedPeriod] nvarchar(100) NOT NULL CONSTRAINT [DF_PortfolioProjects_CompletedPeriod] DEFAULT N''");
    db.Database.ExecuteSqlRaw(
        "IF COL_LENGTH(N'dbo.PortfolioProjects', N'DurationDays') IS NULL ALTER TABLE [dbo].[PortfolioProjects] ADD [DurationDays] int NULL");
    db.Database.ExecuteSqlRaw(
        "IF COL_LENGTH(N'dbo.PortfolioProjects', N'Image') IS NULL ALTER TABLE [dbo].[PortfolioProjects] ADD [Image] nvarchar(max) NULL");
}

static void EnsureProjectOfferColumns(StroiHubDbContext db)
{
    if (db.Database.IsSqlite())
    {
        var connection = db.Database.GetDbConnection();
        var closeConnection = connection.State != System.Data.ConnectionState.Open;
        if (closeConnection) db.Database.OpenConnection();
        var columns = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        try
        {
            using (var command = connection.CreateCommand())
            {
                command.CommandText = "PRAGMA table_info('Projects')";
                using var reader = command.ExecuteReader();
                while (reader.Read())
                    columns.Add(reader.GetString(1));
            }
        }
        finally
        {
            if (closeConnection) db.Database.CloseConnection();
        }

        if (!columns.Contains(nameof(Project.ProposedPeriod)))
            db.Database.ExecuteSqlRaw("ALTER TABLE \"Projects\" ADD COLUMN \"ProposedPeriod\" TEXT NOT NULL DEFAULT ''");
        if (!columns.Contains(nameof(Project.OfferedPrice)))
            db.Database.ExecuteSqlRaw("ALTER TABLE \"Projects\" ADD COLUMN \"OfferedPrice\" TEXT NULL");
        if (!columns.Contains(nameof(Project.OfferedPriceCurrency)))
            db.Database.ExecuteSqlRaw("ALTER TABLE \"Projects\" ADD COLUMN \"OfferedPriceCurrency\" TEXT NOT NULL DEFAULT 'BGN'");
        return;
    }

    db.Database.ExecuteSqlRaw(
        "IF COL_LENGTH(N'dbo.Projects', N'ProposedPeriod') IS NULL ALTER TABLE [dbo].[Projects] ADD [ProposedPeriod] nvarchar(100) NOT NULL CONSTRAINT [DF_Projects_ProposedPeriod] DEFAULT N''");
    db.Database.ExecuteSqlRaw(
        "IF COL_LENGTH(N'dbo.Projects', N'OfferedPrice') IS NULL ALTER TABLE [dbo].[Projects] ADD [OfferedPrice] decimal(18,2) NULL");
    db.Database.ExecuteSqlRaw(
        "IF COL_LENGTH(N'dbo.Projects', N'OfferedPriceCurrency') IS NULL ALTER TABLE [dbo].[Projects] ADD [OfferedPriceCurrency] nvarchar(3) NOT NULL CONSTRAINT [DF_Projects_OfferedPriceCurrency] DEFAULT N'BGN'");
}

static bool ConvertLegacyOfferPricesToEuro(AppData data)
{
    var changed = false;
    foreach (var project in data.Projects)
    {
        if (project.OfferedPrice is not { } legacyPrice ||
            !string.Equals(project.OfferedPriceCurrency, "BGN", StringComparison.OrdinalIgnoreCase))
            continue;
        project.OfferedPrice = decimal.Round(legacyPrice / 1.95583m, 2, MidpointRounding.AwayFromZero);
        project.OfferedPriceCurrency = "EUR";
        changed = true;
    }
    return changed;
}

static bool IsValidPortfolioRequest(PortfolioRequest request) =>
    !string.IsNullOrWhiteSpace(request.Title) &&
    request.Title.Trim().Length <= 100 &&
    !string.IsNullOrWhiteSpace(request.Category) &&
    request.Category.Trim().Length <= 100 &&
    !string.IsNullOrWhiteSpace(request.Description) &&
    request.Description.Trim().Length <= 240 &&
    request.Budget is >= 0 and <= 9999999999999999.99m &&
    request.DurationDays is > 0 &&
    IsValidPortfolioImage(request.Image);

static bool IsValidListingRequest(ListingRequest request) =>
    !string.IsNullOrWhiteSpace(request.Service) &&
    request.Service.Trim().Length <= 100 &&
    !string.IsNullOrWhiteSpace(request.City) &&
    request.City.Trim().Length <= 100 &&
    !string.IsNullOrWhiteSpace(request.Description) &&
    request.Description.Trim().Length <= 2000 &&
    (request.Title?.Trim().Length ?? 0) <= 100;

static void SyncProfessionalServices(AppData data, string userId)
{
    var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
    if (user is null) return;
    user.Services = data.Listings
        .Where(listing => listing.UserId == userId)
        .Select(listing => listing.Service)
        .Distinct(StringComparer.OrdinalIgnoreCase)
        .ToList();
}

static bool IsListingForCity(string listingCity, string city) =>
    listingCity.Equals(city, StringComparison.OrdinalIgnoreCase) ||
    listingCity.StartsWith(city + ",", StringComparison.OrdinalIgnoreCase) ||
    listingCity.StartsWith(city + " · ", StringComparison.OrdinalIgnoreCase);

static bool IsValidPortfolioImage(string? image)
{
    if (string.IsNullOrEmpty(image))
        return true;

    if (image.Length > 2_800_000)
        return false;

    var prefix = new[] { "data:image/jpeg;base64,", "data:image/png;base64,", "data:image/webp;base64," }
        .FirstOrDefault(candidate => image.StartsWith(candidate, StringComparison.OrdinalIgnoreCase));
    if (prefix is null)
        return false;

    try
    {
        var imageBytes = Convert.FromBase64String(image[prefix.Length..]);
        return imageBytes.Length is > 0 and <= 2 * 1024 * 1024;
    }
    catch (FormatException)
    {
        return false;
    }
}

static bool EnsureProfessionalListings(AppData data)
{
    var changed = false;
    foreach (var user in data.Users.Where(user => user.Role is "professional" or "company"))
    {
        var allowedServices = user.Services
            .Where(service => !string.IsNullOrWhiteSpace(service))
            .Select(service => service.Trim())
            .ToHashSet(StringComparer.OrdinalIgnoreCase);

        var removedServices = data.Listings.RemoveAll(listing =>
            listing.UserId == user.Id &&
            !allowedServices.Contains(listing.Service));
        if (removedServices > 0)
            changed = true;

        var seenListings = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var listing in data.Listings
                     .Where(listing => listing.UserId == user.Id)
                     .ToArray())
        {
            var key = $"{listing.Service}\u001F{listing.City}";
            if (seenListings.Add(key))
                continue;

            data.Listings.Remove(listing);
            changed = true;
        }

        foreach (var service in user.Services.Where(service => !string.IsNullOrWhiteSpace(service)))
        {
            var normalizedService = service.Trim();
            if (data.Listings.Any(listing =>
                listing.UserId == user.Id &&
                listing.Service.Equals(normalizedService, StringComparison.OrdinalIgnoreCase) &&
                IsListingForCity(listing.City, user.City)))
                continue;

            data.Listings.Add(new Listing
            {
                Id = Guid.NewGuid().ToString("N"),
                UserId = user.Id,
                Service = normalizedService,
                Title = normalizedService,
                City = user.City,
                Description = user.ProfileDescription,
                CreatedAt = user.CreatedAt
            });
            changed = true;
        }
    }

    return changed;
}

static bool EnsureDemoProfessionals(AppData data, string contentRoot)
{
    var demoProfiles = new[]
    {
        (Name: "Николай Петров", City: "София", Region: "София-град", Category: "Боядисване", Service: "Боядисване на стени", Experience: 8, Photo: "profile-01.png", Description: "Извършвам професионално боядисване на стени, подготовка на повърхности и защита на помещенията."),
        (Name: "Димитър Колев", City: "Благоевград", Region: "Благоевград", Category: "Боядисване", Service: "Шпакловка", Experience: 6, Photo: "profile-02.png", Description: "Извършвам шпакловка, изравняване и подготовка на стени преди боядисване."),
        (Name: "Милен Стоянов", City: "Пловдив", Region: "Пловдив", Category: "Боядисване", Service: "Декоративни мазилки", Experience: 7, Photo: "profile-03.png", Description: "Предлагам нанасяне на декоративни мазилки и обработка на интериорни стени."),
        (Name: "Николай Иванов", City: "Варна", Region: "Варна", Category: "Електро услуги", Service: "Ремонт на електроинсталации", Experience: 11, Photo: "profile-04.png", Description: "Ремонтирам и диагностицирам електроинсталации в жилища и офиси."),
        (Name: "Росен Маринов", City: "Русе", Region: "Русе", Category: "Електро услуги", Service: "Монтаж на осветление", Experience: 9, Photo: "profile-05.jpg", Description: "Монтирам осветителни тела, ключове, аплици и външно осветление."),
        (Name: "Калин Петров", City: "Бургас", Region: "Бургас", Category: "Електро услуги", Service: "Смяна на контакти", Experience: 5, Photo: "profile-06.png", Description: "Сменям и монтирам контакти, ключове и електрически модулни елементи."),
        (Name: "Георги Димитров", City: "Пловдив", Region: "Пловдив", Category: "ВиК услуги", Service: "Смяна на тръби", Experience: 12, Photo: "profile-07.png", Description: "Сменям и ремонтирам водопроводни тръби и свързващи елементи."),
        (Name: "Стефан Василев", City: "Добрич", Region: "Добрич", Category: "ВиК услуги", Service: "Монтаж на санитария", Experience: 8, Photo: "profile-08.png", Description: "Монтирам мивки, тоалетни, душ кабини, смесители и санитарни елементи."),
        (Name: "Васил Николов", City: "Велико Търново", Region: "Велико Търново", Category: "ВиК услуги", Service: "Отпушване на канали", Experience: 10, Photo: "profile-09.jpg", Description: "Отпушвам канали и сифони и отстранявам локални ВиК запушвания."),
        (Name: "Александър Николов", City: "Русе", Region: "Русе", Category: "Монтажи", Service: "Сглобяване на мебели", Experience: 7, Photo: "profile-10.png", Description: "Сглобявам шкафове, легла, бюра и различни видове мебели."),
        (Name: "Йордан Георгиев", City: "Стара Загора", Region: "Стара Загора", Category: "Монтажи", Service: "Монтаж на врати", Experience: 9, Photo: "profile-11.jpg", Description: "Монтирам и регулирам интериорни и входни врати."),
        (Name: "Борислав Иванов", City: "София", Region: "София-град", Category: "Монтажи", Service: "Монтаж на кухни", Experience: 13, Photo: "profile-12.png", Description: "Монтирам кухненски модули, плотове и вградени кухненски елементи."),
        (Name: "Петър Стоянов", City: "Велико Търново", Region: "Велико Търново", Category: "Строителство", Service: "Зидария", Experience: 14, Photo: "profile-13.jpg", Description: "Извършвам зидария, прегради, малки конструкции и ремонтни строителни дейности."),
        (Name: "Георги Тодоров", City: "Плевен", Region: "Плевен", Category: "Строителство", Service: "Изливане на бетон", Experience: 11, Photo: "profile-14.png", Description: "Изливам бетон за основи, подови замазки и малки строителни конструкции."),
        (Name: "Атанас Великов", City: "Шумен", Region: "Шумен", Category: "Строителство", Service: "Изграждане на основи", Experience: 16, Photo: "profile-15.jpg", Description: "Изграждам леки и средни основи и извършвам подготовка на строителни площадки."),
        (Name: "Даниел Петров", City: "Бургас", Region: "Бургас", Category: "Ремонти", Service: "Лепене на плочки", Experience: 10, Photo: "profile-16.jpg", Description: "Поставям стени и подови плочки с подготовка, рязане и фуговане."),
        (Name: "Тодор Димитров", City: "Варна", Region: "Варна", Category: "Ремонти", Service: "Поставяне на ламинат", Experience: 8, Photo: "profile-17.jpg", Description: "Монтирам ламинат и подови первази, включително подготовка на основата."),
        (Name: "Красимир Ангелов", City: "Стара Загора", Region: "Стара Загора", Category: "Ремонти", Service: "Монтаж на гипсокартон", Experience: 12, Photo: "profile-18.jpg", Description: "Монтирам гипсокартонени прегради, тавани и облицовки."),
        (Name: "Мартин Георгиев", City: "Стара Загора", Region: "Стара Загора", Category: "Дограма и остъкляване", Service: "Монтаж на PVC дограма", Experience: 12, Photo: "profile-19.jpg", Description: "Монтирам PVC дограма, подпрозорци и елементи за изолация."),
        (Name: "Стоян Христов", City: "Пловдив", Region: "Пловдив", Category: "Дограма и остъкляване", Service: "Остъкляване на тераси", Experience: 9, Photo: "profile-20.jpg", Description: "Остъклявам тераси и балкони с подходяща дограма и прозоречни системи."),
        (Name: "Владимир Радев", City: "Плевен", Region: "Плевен", Category: "Дограма и остъкляване", Service: "Монтаж на комарници", Experience: 6, Photo: "profile-21.jpg", Description: "Монтирам външни и вътрешни комарници за прозорци и врати."),
        (Name: "Христо Михайлов", City: "Плевен", Region: "Плевен", Category: "Почистване", Service: "Почистване след ремонт", Experience: 5, Photo: "profile-22.jpg", Description: "Извършвам професионално почистване и премахване на строителна прах и остатъци."),
        (Name: "Елена Иванова", City: "София", Region: "София-град", Category: "Почистване", Service: "Основно почистване", Experience: 7, Photo: "profile-23.jpg", Description: "Предлагам основно почистване на жилища, кухни, баня и труднодостъпни повърхности."),
        (Name: "Мария Георгиева", City: "Бургас", Region: "Бургас", Category: "Почистване", Service: "Почистване на прозорци", Experience: 6, Photo: "profile-24.jpg", Description: "Почиства прозорци, рамки и стъклени повърхности без следи.")
    };
    var changed = false;
    var demoProfileNumbers = new HashSet<int>();
    for (var index = 0; index < demoProfiles.Length; index++)
    {
        var profile = demoProfiles[index];
        const string photoPrefix = "profile-";
        var photoName = Path.GetFileNameWithoutExtension(profile.Photo);
        if (!photoName.StartsWith(photoPrefix, StringComparison.Ordinal) ||
            !int.TryParse(photoName.AsSpan(photoPrefix.Length), NumberStyles.None, CultureInfo.InvariantCulture, out var profileNumber) ||
            profileNumber is < 1 or > 24 ||
            !demoProfileNumbers.Add(profileNumber))
            throw new InvalidOperationException("Demo professional photos must map uniquely to profile-01 through profile-24.");
        var email = profileNumber == 1
            ? "master@stroihub.bg"
            : $"demo-pro-{profileNumber:D2}@example.invalid";
        const string demoPassword = "Master123!";
        var user = data.Users.FirstOrDefault(candidate =>
            candidate.Email.Equals(email, StringComparison.OrdinalIgnoreCase) ||
            (profileNumber == 1 && candidate.Email.Equals("demo-pro-01@example.invalid", StringComparison.OrdinalIgnoreCase)));
        if (user is null)
        {
            user = new User
            {
                Id = Guid.NewGuid().ToString("N"),
                Email = email,
                Password = HashPassword(demoPassword),
                Role = "professional",
                CreatedAt = DateTimeOffset.UtcNow
            };
            data.Users.Add(user);
            changed = true;
        }
        else if (!VerifyPassword(demoPassword, user.Password))
        {
            user.Password = HashPassword(demoPassword);
            changed = true;
        }
        if (!user.Email.Equals(email, StringComparison.OrdinalIgnoreCase))
        {
            user.Email = email;
            changed = true;
        }

        var profilePhotosPath = Path.Combine(contentRoot, "images", "profiles");
        var profilePhotoFileName = new[] { ".jpg", ".png" }
            .Select(extension => profile.Name + extension)
            .FirstOrDefault(fileName => File.Exists(Path.Combine(profilePhotosPath, fileName)));
        
        string profilePhoto;
        if (!string.IsNullOrEmpty(profilePhotoFileName))
        {
            profilePhoto = user.ProfilePhoto.StartsWith("data:image/", StringComparison.OrdinalIgnoreCase)
                ? user.ProfilePhoto
                : "/images/profiles/" + Uri.EscapeDataString(profilePhotoFileName);
        }
        else
        {
            if (profileNumber == 1)
            {
                profilePhoto = "/images/profiles/Иван%20Петров.png";
            }
            else
            {
                Console.WriteLine($"⚠️  Снимка на '{profile.Name}' не е намерена (profile-{profileNumber:D2}). Използвам генерирана.");
                profilePhoto = "";
            }
        }
        
        var description = profile.Description;
        if (user.Name != profile.Name || user.City != profile.City || user.Region != profile.Region ||
            user.PrimaryCategory != profile.Category || user.Experience != profile.Experience ||
            user.ProfileDescription != description || user.ProfilePhoto != profilePhoto ||
            !user.Categories.SequenceEqual([profile.Category]) ||
            !user.Services.SequenceEqual([profile.Service]))
        {
            user.Name = profile.Name;
            user.City = profile.City;
            user.Region = profile.Region;
            user.PrimaryCategory = profile.Category;
            user.Categories = [profile.Category];
            user.Services = [profile.Service];
            user.Experience = profile.Experience;
            user.ProfileDescription = description;
            user.ProfilePhoto = profilePhoto;
            changed = true;
        }

        foreach (var listing in data.Listings.Where(listing => listing.UserId == user.Id))
        {
            if (listing.Service == profile.Service && listing.Title == profile.Service &&
                listing.City == profile.City && listing.Description == description)
                continue;
            listing.Service = profile.Service;
            listing.Title = profile.Service;
            listing.City = profile.City;
            listing.Description = description;
            changed = true;
        }

        if (!data.Listings.Any(listing => listing.UserId == user.Id))
        {
            data.Listings.Add(new Listing
            {
                Id = Guid.NewGuid().ToString("N"),
                UserId = user.Id,
                Service = profile.Service,
                Title = profile.Service,
                City = profile.City,
                Description = description,
                CreatedAt = user.CreatedAt
            });
            changed = true;
        }
    }

    if (demoProfileNumbers.Count != 24)
        throw new InvalidOperationException("Demo professionals must include every photo mapping from profile-01 through profile-24.");

    return changed;
}

static bool IsDemoProfessional(User user) =>
    TryGetDemoProfileNumber(user, out _);

static bool TryGetDemoProfileNumber(User user, out int profileNumber)
{
    if (user.Email.Equals("master@stroihub.bg", StringComparison.OrdinalIgnoreCase))
    {
        profileNumber = 1;
        return true;
    }
    if (user.Email.StartsWith("demo-pro-", StringComparison.OrdinalIgnoreCase) &&
        user.Email.EndsWith("@example.invalid", StringComparison.OrdinalIgnoreCase) &&
        int.TryParse(user.Email.AsSpan("demo-pro-".Length, 2), NumberStyles.None, CultureInfo.InvariantCulture, out profileNumber))
        return profileNumber is >= 1 and <= 24;

    profileNumber = 0;
    return false;
}

static string? GetDemoProjectImage(User user)
{
    if (!TryGetDemoProfileNumber(user, out var profileNumber))
        return null;

    var tableNumberByProfileNumber = new[]
    {
        7, 8, 9, 4, 5, 6, 1, 2, 3, 16, 17, 18,
        10, 11, 12, 13, 14, 15, 19, 20, 21, 22, 23, 24
    };
    var tableNumber = tableNumberByProfileNumber[profileNumber - 1];
    return $"/images/projects/project_{tableNumber:D2}.jpg";
}

static bool EnsureDemoPortfolioProjects(AppData data)
{
    var projectSeeds = new[]
    {
        (Title:"Освежаване на дневна и коридор", Description:"Подготвих стените, защитих пода и нанесох два равномерни слоя интериорна боя.", Budget:680m, DurationDays:5),
        (Title:"Изравняване на стени преди боядисване", Description:"Шпакловах и загладих стените в две стаи, след което подготвих повърхностите за боядисване.", Budget:920m, DurationDays:7),
        (Title:"Декоративна мазилка в дневна", Description:"Нанесох декоративна мазилка върху акцентна стена и обработих краищата за равномерен завършек.", Budget:1250m, DurationDays:10),
        (Title:"Ремонт на електроинсталация в жилище", Description:"Подмених износени участъци от инсталацията и проверих свързването на осветителните кръгове.", Budget:1850m, DurationDays:12),
        (Title:"Монтаж на осветление в апартамент", Description:"Монтирах осветителни тела в дневната и спалнята и проверих работата на всеки ключ.", Budget:340m, DurationDays:2),
        (Title:"Подмяна на контакти и ключове", Description:"Подмених старите контакти и ключове в три помещения и проверих стабилността на монтажа.", Budget:220m, DurationDays:1),
        (Title:"Подмяна на водопроводни тръби", Description:"Подмених участък от водопроводната инсталация в баня и проверих връзките за течове.", Budget:1650m, DurationDays:8),
        (Title:"Монтаж на санитария в баня", Description:"Монтирах мивка, смесител и санитарни елементи, след което проверих оттичането и връзките.", Budget:780m, DurationDays:3),
        (Title:"Отпушване на канал и сифон", Description:"Почистих запушен канал и сифона в банята и проверих нормалното оттичане на водата.", Budget:160m, DurationDays:1),
        (Title:"Сглобяване на мебели за спалня", Description:"Сглобих гардероб, легло и нощни шкафчета и нивелирах мебелите на място.", Budget:250m, DurationDays:2),
        (Title:"Монтаж на интериорни врати", Description:"Монтирах две интериорни врати и регулирах пантите и заключващите механизми.", Budget:420m, DurationDays:2),
        (Title:"Монтаж на кухненски модули", Description:"Сглобих и подредих кухненските модули, монтирах плота и регулирах вратите.", Budget:1200m, DurationDays:5),
        (Title:"Зидария на вътрешна преграда", Description:"Изградих вътрешна преграда и подготвих повърхностите за последваща довършителна работа.", Budget:2300m, DurationDays:10),
        (Title:"Бетонова площадка към къща", Description:"Подготвих основата и излях бетонова площадка с равна повърхност и оформен наклон.", Budget:1800m, DurationDays:4),
        (Title:"Изграждане на основи за пристройка", Description:"Подготвих терена и изпълних основи според зададените размери на малка пристройка.", Budget:3600m, DurationDays:15),
        (Title:"Полагане на плочки в баня", Description:"Подготвих основата и положих стенни и подови плочки с прецизно оформени фуги.", Budget:1450m, DurationDays:6),
        (Title:"Поставяне на ламинат в две стаи", Description:"Подготвих пода, положих ламинат и монтирах первази в дневната и спалнята.", Budget:780m, DurationDays:3),
        (Title:"Монтаж на гипсокартонен таван", Description:"Монтирах конструкция и гипсокартонен таван в коридор, след което обработих фугите.", Budget:1300m, DurationDays:5),
        (Title:"Монтаж на PVC дограма", Description:"Демонтирах старата дограма и монтирах нови PVC прозорци с уплътняване на фугите.", Budget:2100m, DurationDays:7),
        (Title:"Остъкляване на тераса", Description:"Монтирах остъкляване на тераса и проверих отварянето и затварянето на крилата.", Budget:3400m, DurationDays:10),
        (Title:"Монтаж на комарници за прозорци", Description:"Измерих и монтирах комарници на прозорците в жилището и проверих прилепването им.", Budget:250m, DurationDays:1),
        (Title:"Почистване след ремонт на апартамент", Description:"Почистих строителен прах и остатъци от ремонт от подове, повърхности и прозорци.", Budget:320m, DurationDays:2),
        (Title:"Основно почистване на жилище", Description:"Извърших основно почистване на кухня, баня и жилищни помещения, включително труднодостъпни места.", Budget:180m, DurationDays:1),
        (Title:"Почистване на прозорци и рамки", Description:"Почистих стъклените повърхности и рамките отвътре и отвън без следи.", Budget:120m, DurationDays:1)
    };
    var demoProfessionals = data.Users.Where(IsDemoProfessional).ToList();
    if (demoProfessionals.Count != projectSeeds.Length)
        throw new InvalidOperationException($"Expected {projectSeeds.Length} demo professionals, found {demoProfessionals.Count}.");

    var changed = false;
    var tableNumberByProfileNumber = new[]
    {
        7, 8, 9, 4, 5, 6, 1, 2, 3, 16, 17, 18,
        10, 11, 12, 13, 14, 15, 19, 20, 21, 22, 23, 24
    };
    foreach (var professional in demoProfessionals)
    {
        if (!TryGetDemoProfileNumber(professional, out var profileNumber))
            throw new InvalidOperationException($"Demo professional email '{professional.Email}' has an invalid profile number.");
        var seed = projectSeeds[profileNumber - 1];
        var tableNumber = tableNumberByProfileNumber[profileNumber - 1];
        var projectImage = $"/images/projects/project_{tableNumber:D2}.jpg";
        var existingProject = data.PortfolioProjects.FirstOrDefault(project => project.UserId == professional.Id);
        if (existingProject is not null)
        {
            var changedExistingProject = false;
            if (existingProject.Id == $"demo-portfolio-{profileNumber:D2}" && existingProject.DurationDays is null)
            {
                existingProject.DurationDays = seed.DurationDays;
                changedExistingProject = true;
            }
            if (existingProject.Image != projectImage)
            {
                existingProject.Image = projectImage;
                changedExistingProject = true;
            }
            if (changedExistingProject)
                changed = true;
            continue;
        }

        var listing = data.Listings.FirstOrDefault(candidate => candidate.UserId == professional.Id);
        if (listing is null)
            throw new InvalidOperationException($"Demo professional '{professional.Email}' has no service listing.");

        data.PortfolioProjects.Add(new PortfolioProject
        {
            Id = $"demo-portfolio-{profileNumber:D2}",
            UserId = professional.Id,
            Title = seed.Title,
            Category = listing.Service,
            Description = seed.Description,
            Budget = seed.Budget,
            DurationDays = seed.DurationDays,
            Image = projectImage,
            CreatedAt = DateTimeOffset.UtcNow
        });
        changed = true;
    }

    return changed;
}

static bool HasData(AppData data) =>
    data.Users.Count > 0 ||
    data.Projects.Count > 0 ||
    data.Listings.Count > 0 ||
    data.PortfolioProjects.Count > 0 ||
    data.Messages.Count > 0 ||
    data.Favorites.Count > 0;

static bool IsProfessionalCategory(string category) =>
    category is "Боядисване" or "Електро услуги" or "ВиК услуги" or "Монтажи" or
        "Строителство" or "Ремонти" or "Дограма и остъкляване" or "Почистване";

static bool IsValidPhone(string phone)
{
    var normalized = NormalizePhone(phone);
    if (!System.Text.RegularExpressions.Regex.IsMatch(normalized, @"^\+[1-9]\d{6,14}$"))
        return false;
    var digits = normalized[1..];
    var countryCallingCodes = "1 7 20 27 30 31 32 33 34 36 39 40 41 43 44 45 46 47 48 49 " +
        "51 52 53 54 55 56 57 58 60 61 62 63 64 65 66 81 82 84 86 " +
        "90 91 92 93 94 95 98 211 212 213 216 218 " +
        "220 221 222 223 224 225 226 227 228 229 230 231 232 233 234 " +
        "235 236 237 238 239 240 241 242 243 244 245 246 247 248 249 " +
        "250 251 252 253 254 255 256 257 258 260 261 262 263 264 265 266 267 268 269 " +
        "290 291 297 298 299 " +
        "350 351 352 353 354 355 356 357 358 359 370 371 372 373 374 375 376 377 378 380 381 382 383 385 386 387 389 " +
        "420 421 423 " +
        "500 501 502 503 504 505 506 507 508 509 " +
        "590 591 592 593 594 595 596 597 598 599 " +
        "670 672 673 674 675 676 677 678 679 680 681 682 683 685 686 687 688 689 690 691 692 " +
        "850 852 853 855 856 880 886 " +
        "960 961 962 963 964 965 966 967 968 970 971 972 973 974 975 976 977 " +
        "992 993 994 995 996 998";
    return countryCallingCodes.Split(' ').Any(code =>
    {
        if (!digits.StartsWith(code, StringComparison.Ordinal))
            return false;
        var nationalNumber = digits[code.Length..];
        return code == "359"
            ? System.Text.RegularExpressions.Regex.IsMatch(nationalNumber, @"^[2-9]\d{6,8}$")
            : nationalNumber.Length >= 4;
    });
}

static bool IsValidEmail(string? email)
{
    if (string.IsNullOrWhiteSpace(email) || email.Trim().Length > 254 ||
        !System.Net.Mail.MailAddress.TryCreate(email.Trim(), out _))
        return false;

    var value = email.Trim();
    var separator = value.IndexOf('@');
    if (separator <= 0 || separator != value.LastIndexOf('@'))
        return false;

    var labels = value[(separator + 1)..].Split('.');
    if (labels.Length < 2 || labels.Any(label =>
            label.Length is < 2 or > 63 ||
            !System.Text.RegularExpressions.Regex.IsMatch(label, @"^[a-z0-9](?:[a-z0-9-]*[a-z0-9])$", System.Text.RegularExpressions.RegexOptions.IgnoreCase)))
        return false;

    var topLevelDomain = labels[^1];
    return System.Text.RegularExpressions.Regex.IsMatch(topLevelDomain, @"^[a-z]{2,}$", System.Text.RegularExpressions.RegexOptions.IgnoreCase) ||
        System.Text.RegularExpressions.Regex.IsMatch(topLevelDomain, @"^xn--[a-z0-9-]{2,}$", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
}

static bool IsValidPassword(string? password) =>
    password is { Length: >= 8 and <= 128 } &&
    password.Any(char.IsUpper) &&
    password.Any(char.IsLower) &&
    password.Any(char.IsDigit);

static string NormalizePhone(string? phone)
{
    var normalized = System.Text.RegularExpressions.Regex.Replace(phone?.Trim() ?? "", @"[\s().-]", "");
    return normalized.StartsWith("+3590", StringComparison.Ordinal)
        ? normalized.Remove(4, 1)
        : normalized;
}

static bool IsValidRegion(string? region) =>
    region is "Благоевград" or "Бургас" or "Варна" or "Велико Търново" or
        "Видин" or "Враца" or "Габрово" or "Добрич" or "Кърджали" or
        "Кюстендил" or "Ловеч" or "Монтана" or "Пазарджик" or "Перник" or
        "Плевен" or "Пловдив" or "Разград" or "Русе" or "Силистра" or
        "Сливен" or "Смолян" or "София-град" or "София-област" or
        "Стара Загора" or "Търговище" or "Хасково" or "Шумен" or "Ямбол";

static bool IsCityInRegion(
    IReadOnlyDictionary<string, List<string>> citiesByRegion,
    string? region,
    string? city) =>
    region is not null &&
    city is not null &&
    citiesByRegion.TryGetValue(region, out var cities) &&
    cities.Contains(city.Trim(), StringComparer.Ordinal);

static List<string> GetProfessionalCities(User professional, IEnumerable<Listing> listings)
{
    var additionalCities = string.IsNullOrWhiteSpace(professional.AdditionalCities)
        ? Array.Empty<string>()
        : professional.AdditionalCities.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
    return listings.Select(listing => listing.City)
        .Append(professional.City)
        .Concat(additionalCities)
        .Where(city => !string.IsNullOrWhiteSpace(city))
        .Select(city => city.Trim())
        .Distinct(StringComparer.OrdinalIgnoreCase)
        .ToList();
}

static List<DateOnly> GetProfessionalBusyDates(AppData data, User professional)
{
    var busyDates = new HashSet<DateOnly>();
    var today = DateOnly.FromDateTime(DateTime.Today);
    var periodOffset = professional.Id.Sum(character => (int)character) % 3;
    var monthStart = new DateOnly(today.Year, today.Month, 1);
    var preferredDay = 26 + periodOffset;
    var currentMonthLastDay = DateTime.DaysInMonth(monthStart.Year, monthStart.Month);
    var samplePeriodStart = new DateOnly(
        monthStart.Year,
        monthStart.Month,
        Math.Min(preferredDay, currentMonthLastDay - 2));
    if (samplePeriodStart < today)
    {
        var nextMonth = monthStart.AddMonths(1);
        var nextMonthLastDay = DateTime.DaysInMonth(nextMonth.Year, nextMonth.Month);
        samplePeriodStart = new DateOnly(
            nextMonth.Year,
            nextMonth.Month,
            Math.Min(preferredDay, nextMonthLastDay - 2));
    }
    for (var day = 0; day < 3; day++)
        busyDates.Add(samplePeriodStart.AddDays(day));

    foreach (var project in data.Projects.Where(project =>
                 project.ProfessionalId == professional.Id &&
                 project.Status is "Прието" or "В процес на обсъждане"))
    {
        if (TryParsePreferredPeriod(GetProjectPeriod(project), out var periodStart, out var periodEnd))
        {
            for (var date = periodStart; ; date = date.AddDays(1))
            {
                busyDates.Add(date);
                if (date == periodEnd) break;
            }
        }
    }

    return busyDates.Order().ToList();
}

static bool TryParsePreferredDate(string? value, out DateOnly date) =>
    DateOnly.TryParseExact(value, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out date) ||
    DateOnly.TryParseExact(value, "dd.MM.yyyy", CultureInfo.InvariantCulture, DateTimeStyles.None, out date);

static bool TryParsePreferredPeriod(string? value, out DateOnly start, out DateOnly end)
{
    start = default;
    end = default;
    var dates = value?.Split('/');
    if (dates is { Length: 2 } &&
        TryParsePreferredDate(dates[0], out start) &&
        TryParsePreferredDate(dates[1], out end))
        return end >= start;
    if (!TryParsePreferredDate(value, out start)) return false;
    end = start;
    return true;
}

static bool TryParseBookablePeriod(string? value, out DateOnly start, out DateOnly end)
{
    if (!TryParsePreferredPeriod(value, out start, out end) ||
        start < DateOnly.FromDateTime(DateTime.Today) ||
        end <= start ||
        end > GetLatestSelectableDate())
    {
        start = default;
        end = default;
        return false;
    }
    return true;
}

static string GetProjectPeriod(Project project) =>
    string.IsNullOrWhiteSpace(project.ProposedPeriod) ? project.PreferredPeriod : project.ProposedPeriod;

static DateOnly GetLatestSelectableDate()
{
    var today = DateOnly.FromDateTime(DateTime.Today);
    return new DateOnly(today.Year, today.Month, 1).AddMonths(13).AddDays(-1);
}

static bool IsServiceInCategory(string category, string service) => category switch
{
    "Боядисване" => service is "Боядисване на стени" or "Шпакловка" or "Декоративни мазилки",
    "Електро услуги" => service is "Ремонт на електроинсталации" or "Монтаж на осветление" or "Смяна на контакти",
    "ВиК услуги" => service is "Смяна на тръби" or "Монтаж на санитария" or "Отпушване на канали",
    "Монтажи" => service is "Сглобяване на мебели" or "Монтаж на врати" or "Монтаж на кухни",
    "Строителство" => service is "Зидария" or "Изливане на бетон" or "Изграждане на основи",
    "Ремонти" => service is "Лепене на плочки" or "Поставяне на ламинат" or "Монтаж на гипсокартон",
    "Дограма и остъкляване" => service is "Монтаж на PVC дограма" or "Остъкляване на тераси" or "Монтаж на комарници",
    "Почистване" => service is "Почистване след ремонт" or "Основно почистване" or "Почистване на прозорци",
    _ => false
};

static string[] GetServiceCategories(string service) =>
    new[]
    {
        "Боядисване", "Електро услуги", "ВиК услуги", "Монтажи",
        "Строителство", "Ремонти", "Дограма и остъкляване", "Почистване"
    }
    .Where(category => IsServiceInCategory(category, service))
    .ToArray();

static bool IsValidImageDataUrl(string? value, int maxLength)
{
    if (string.IsNullOrEmpty(value)) return true;
    if (value.Length > maxLength) return false;
    var separator = value.IndexOf(',');
    if (separator < 0 ||
        value[..separator] is not ("data:image/jpeg;base64" or "data:image/png;base64" or "data:image/webp;base64"))
        return false;
    try
    {
        return Convert.FromBase64String(value[(separator + 1)..]).Length <= 2 * 1024 * 1024;
    }
    catch (FormatException)
    {
        return false;
    }
}

static void SaveData(IDbContextFactory<StroiHubDbContext> dbFactory, AppData data)
{
    using var db = dbFactory.CreateDbContext();
    using var transaction = db.Database.BeginTransaction();
    SyncRows(db.Users, data.Users, user => user.Id);
    SyncRows(db.Projects, data.Projects, project => project.Id);
    SyncRows(db.Listings, data.Listings, listing => listing.Id);
    SyncRows(db.PortfolioProjects, data.PortfolioProjects, project => project.Id);
    SyncRows(db.Messages, data.Messages, message => message.Id);
    SyncRows(db.Favorites, data.Favorites, favorite => (favorite.UserId, favorite.ProfessionalId));
    SyncRows(db.Reviews, data.Reviews, review => review.Id);
    db.SaveChanges();
    transaction.Commit();

    // AppData is the complete snapshot for this single server instance.
    void SyncRows<TEntity, TKey>(DbSet<TEntity> table, List<TEntity> rows, Func<TEntity, TKey> key)
        where TEntity : class where TKey : notnull
    {
        var pending = rows.ToDictionary(key);
        foreach (var stored in table.ToList())
        {
            if (pending.Remove(key(stored), out var current))
                db.Entry(stored).CurrentValues.SetValues(current);
            else
                table.Remove(stored);
        }
        table.AddRange(pending.Values);
    }
}

static string HashPassword(string password)
{
    var salt = RandomNumberGenerator.GetBytes(16);
    var hash = Rfc2898DeriveBytes.Pbkdf2(password, salt, 120_000, HashAlgorithmName.SHA256, 32);
    return $"{Convert.ToBase64String(salt)}.{Convert.ToBase64String(hash)}";
}

static bool VerifyPassword(string password, string stored)
{
    var parts = stored.Split('.');
    if (parts.Length != 2) return false;
    try
    {
        var salt = Convert.FromBase64String(parts[0]);
        var expected = Convert.FromBase64String(parts[1]);
        var actual = Rfc2898DeriveBytes.Pbkdf2(password, salt, 120_000, HashAlgorithmName.SHA256, expected.Length);
        return CryptographicOperations.FixedTimeEquals(actual, expected);
    }
    catch (FormatException) { return false; }
}

static string CreateToken() => Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));

record RegisterRequest(
    string Name,
    string Email,
    string Password,
    string? Role,
    string? Phone,
    string? City,
    string? Region = null,
    string? AdditionalCities = null,
    string? PrimaryCategory = null,
    List<string>? Categories = null,
    List<string>? Services = null,
    int? Experience = null,
    string? ProfileDescription = null,
    string? WorkPreference = null,
    string? ProfessionalLink = null,
    string? ProfilePhoto = null,
    bool TermsAccepted = false,
    bool PrivacyAccepted = false);
record LoginRequest(string Email, string Password);
record AccountUpdateRequest(string Name, string Email, string? Phone, string? City, string? ProfileDescription, int? Experience, string? ProfilePhoto = null);
record ProjectRequest(string Name, string Description, string? Service, string? City, string? PreferredPeriod, string? ProfessionalId);
record FavoritesRequest(List<string> ProfessionalIds);
record RequestStatusUpdate(string Status);
record IncomingRequestUpdate(string Status, string? ProposedPeriod = null, decimal? OfferedPrice = null);
record ReviewRequest(string ProjectId, int Rating, string Comment);
record PublishedReview(string Author, string AuthorPhoto, int Rating, string Comment, DateTimeOffset CreatedAt, bool IsDemo, string Service, string City);
record DemoReviewSeed(string Author, string Photo, int Rating, string Comment, int Day);
record PortfolioRequest(string Title, string Category, string Description, decimal? Budget, int? DurationDays, string? Image = null);
record ListingRequest(string Service, string City, string Description, string? Title);
record AdminUserUpdateRequest(string Name, string Email, string? Phone, string? City);
record ContactRequest(string Name, string Email, string Topic, string Message);
class AppData { public List<User> Users { get; set; } = []; public List<Project> Projects { get; set; } = []; public List<Listing> Listings { get; set; } = []; public List<PortfolioProject> PortfolioProjects { get; set; } = []; public List<ContactMessage> Messages { get; set; } = []; public List<Favorite> Favorites { get; set; } = []; public List<Review> Reviews { get; set; } = []; }
class User { public string Id { get; set; } = ""; public string Name { get; set; } = ""; public string Email { get; set; } = ""; public string Password { get; set; } = ""; public string Role { get; set; } = "client"; public string Phone { get; set; } = ""; public string City { get; set; } = ""; public string Region { get; set; } = ""; public string AdditionalCities { get; set; } = ""; public string PrimaryCategory { get; set; } = ""; public List<string> Categories { get; set; } = []; public List<string> Services { get; set; } = []; public string WorkPreference { get; set; } = ""; public string ProfessionalLink { get; set; } = ""; public string ProfilePhoto { get; set; } = ""; public List<string> PortfolioPhotos { get; set; } = []; public DateTimeOffset? TermsAcceptedAt { get; set; } public DateTimeOffset? PrivacyAcceptedAt { get; set; } public string ProfileDescription { get; set; } = ""; public int? Experience { get; set; } public string PasswordResetTokenHash { get; set; } = ""; public DateTimeOffset? PasswordResetExpiresAt { get; set; } public DateTimeOffset CreatedAt { get; set; } }
class Project { public string Id { get; set; } = ""; public string UserId { get; set; } = ""; public string Name { get; set; } = ""; public string Phone { get; set; } = ""; public string Description { get; set; } = ""; public string Service { get; set; } = ""; public string City { get; set; } = ""; public string PreferredPeriod { get; set; } = ""; public string ProposedPeriod { get; set; } = ""; public decimal? OfferedPrice { get; set; } public string OfferedPriceCurrency { get; set; } = "EUR"; public string ProfessionalId { get; set; } = ""; public string Status { get; set; } = "Изпратено"; public DateTimeOffset CreatedAt { get; set; } }
class Listing { public string Id { get; set; } = ""; public string UserId { get; set; } = ""; public string Service { get; set; } = ""; public string Title { get; set; } = ""; public string City { get; set; } = ""; public string Description { get; set; } = ""; public DateTimeOffset CreatedAt { get; set; } }
class PortfolioProject { public string Id { get; set; } = ""; public string UserId { get; set; } = ""; public string Title { get; set; } = ""; public string Category { get; set; } = ""; public string Description { get; set; } = ""; public decimal? Budget { get; set; } public string CompletedPeriod { get; set; } = ""; public int? DurationDays { get; set; } public string? Image { get; set; } public DateTimeOffset CreatedAt { get; set; } }
class Favorite { public string UserId { get; set; } = ""; public string ProfessionalId { get; set; } = ""; }
class Review { public string Id { get; set; } = ""; public string ProjectId { get; set; } = ""; public string ProfessionalId { get; set; } = ""; public string ReviewerId { get; set; } = ""; public int Rating { get; set; } public string Comment { get; set; } = ""; public DateTimeOffset CreatedAt { get; set; } }
class ContactMessage { public string Id { get; set; } = ""; public string Name { get; set; } = ""; public string Email { get; set; } = ""; public string Topic { get; set; } = ""; public string Message { get; set; } = ""; public DateTimeOffset CreatedAt { get; set; } }

class StroiHubDbContext(DbContextOptions<StroiHubDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<Listing> Listings => Set<Listing>();
    public DbSet<PortfolioProject> PortfolioProjects => Set<PortfolioProject>();
    public DbSet<Favorite> Favorites => Set<Favorite>();
    public DbSet<ContactMessage> Messages => Set<ContactMessage>();
    public DbSet<Review> Reviews => Set<Review>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        var users = modelBuilder.Entity<User>();
        users.HasKey(user => user.Id);
        users.Property(user => user.Id).HasMaxLength(32);
        users.Property(user => user.Email).HasMaxLength(254).IsRequired();
        users.HasIndex(user => user.Email).IsUnique();
        ConfigureStringList(users.Property(user => user.Categories));
        ConfigureStringList(users.Property(user => user.Services));
        ConfigureStringList(users.Property(user => user.PortfolioPhotos));

        var projects = modelBuilder.Entity<Project>();
        projects.HasKey(project => project.Id);
        projects.Property(project => project.Id).HasMaxLength(32);
        projects.Property(project => project.UserId).HasMaxLength(32);
        projects.Property(project => project.ProfessionalId).HasMaxLength(32);
        projects.Property(project => project.ProposedPeriod).HasMaxLength(100);
        projects.Property(project => project.OfferedPrice).HasPrecision(18, 2);
        projects.Property(project => project.OfferedPriceCurrency).HasMaxLength(3).HasDefaultValue("EUR");
        projects.HasOne<User>().WithMany().HasForeignKey(project => project.UserId).OnDelete(DeleteBehavior.Cascade);
        projects.HasOne<User>().WithMany().HasForeignKey(project => project.ProfessionalId).OnDelete(DeleteBehavior.Restrict);

        var listings = modelBuilder.Entity<Listing>();
        listings.HasKey(listing => listing.Id);
        listings.Property(listing => listing.Id).HasMaxLength(32);
        listings.Property(listing => listing.UserId).HasMaxLength(32);
        listings.HasOne<User>().WithMany().HasForeignKey(listing => listing.UserId).OnDelete(DeleteBehavior.Cascade);

        var portfolioProjects = modelBuilder.Entity<PortfolioProject>();
        portfolioProjects.HasKey(project => project.Id);
        portfolioProjects.Property(project => project.Id).HasMaxLength(32);
        portfolioProjects.Property(project => project.UserId).HasMaxLength(32);
        portfolioProjects.Property(project => project.Budget).HasPrecision(18, 2);
        portfolioProjects.Property(project => project.CompletedPeriod).HasMaxLength(100);
        portfolioProjects.HasOne<User>().WithMany().HasForeignKey(project => project.UserId).OnDelete(DeleteBehavior.Cascade);

        var favorites = modelBuilder.Entity<Favorite>();
        favorites.HasKey(favorite => new { favorite.UserId, favorite.ProfessionalId });
        favorites.Property(favorite => favorite.UserId).HasMaxLength(32);
        favorites.Property(favorite => favorite.ProfessionalId).HasMaxLength(32);
        favorites.HasOne<User>().WithMany().HasForeignKey(favorite => favorite.UserId).OnDelete(DeleteBehavior.Cascade);
        favorites.HasOne<User>().WithMany().HasForeignKey(favorite => favorite.ProfessionalId).OnDelete(DeleteBehavior.NoAction);

        var messages = modelBuilder.Entity<ContactMessage>();
        messages.HasKey(message => message.Id);
        messages.Property(message => message.Id).HasMaxLength(32);
        messages.Property(message => message.Email).HasMaxLength(254);

        var reviews = modelBuilder.Entity<Review>();
        reviews.HasKey(review => review.Id);
        reviews.Property(review => review.Id).HasMaxLength(32);
        reviews.Property(review => review.ProjectId).HasMaxLength(32);
        reviews.HasIndex(review => review.ProjectId).IsUnique();
        reviews.Property(review => review.ProfessionalId).HasMaxLength(32);
        reviews.Property(review => review.ReviewerId).HasMaxLength(32);
        reviews.Property(review => review.Comment).HasMaxLength(1000);
        reviews.HasOne<Project>().WithMany().HasForeignKey(review => review.ProjectId).OnDelete(DeleteBehavior.Cascade);
        reviews.HasOne<User>().WithMany().HasForeignKey(review => review.ProfessionalId).OnDelete(DeleteBehavior.NoAction);
        reviews.HasOne<User>().WithMany().HasForeignKey(review => review.ReviewerId).OnDelete(DeleteBehavior.NoAction);
    }

    private static void ConfigureStringList(PropertyBuilder<List<string>> property)
    {
        var converter = new ValueConverter<List<string>, string>(
            value => JsonSerializer.Serialize(value, (JsonSerializerOptions?)null),
            value => JsonSerializer.Deserialize<List<string>>(value, (JsonSerializerOptions?)null) ?? new List<string>());
        var comparer = new ValueComparer<List<string>>(
            (left, right) => left!.SequenceEqual(right!),
            value => value.Aggregate(0, (hash, item) => HashCode.Combine(hash, item.GetHashCode())),
            value => value.ToList());
        property.HasConversion(converter);
        property.Metadata.SetValueComparer(comparer);
    }
}
