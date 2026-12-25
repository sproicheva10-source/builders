using System.Globalization;
using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.AspNetCore.Http.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.ChangeTracking;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;

if (args is ["--local-admin-setup"] && OperatingSystem.IsWindows())
{
    LocalAdmin.ShowSetup();
    return;
}

var contentRoot = ResolveContentRoot();
var locationsPath = Path.Combine(contentRoot, "locations.json");
var citiesByRegion = JsonSerializer.Deserialize<Dictionary<string, List<string>>>(File.ReadAllText(locationsPath))
    ?? throw new InvalidDataException($"Location data at '{locationsPath}' is empty.");
var builder = WebApplication.CreateBuilder(new WebApplicationOptions
{
    Args = args,
    ContentRootPath = contentRoot,
    WebRootPath = "wwwroot"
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
builder.Services.AddHttpClient();
WebSecurity.AddLimits(builder.Services);
var app = builder.Build();
var legacyDataPath = Path.Combine(app.Environment.ContentRootPath, "data.json");
var dataLock = new object();
var dbFactory = app.Services.GetRequiredService<IDbContextFactory<StroiHubDbContext>>();
var liveData = LoadData(dbFactory, legacyDataPath);
var dataChanged = false;
dataChanged |= EnsureServiceCatalog(liveData);

var demoMode = app.Environment.IsDevelopment();
var adminPassword = Environment.GetEnvironmentVariable("STROIHUB_ADMIN_PASSWORD");
var useLocalSetup = demoMode && OperatingSystem.IsWindows() && adminPassword is null;
if (useLocalSetup && OperatingSystem.IsWindows() &&
    !liveData.Users.Any(u => u.Role == "admin" && u.Password.StartsWith("v2.", StringComparison.Ordinal)))
    adminPassword = LocalAdmin.Open(create: true).Password;
var seedCatalog = demoMode || (app.Configuration.GetValue<bool>("STROIHUB_SAMPLE_CATALOG") &&
    !liveData.Users.Any(u => u.Role is "professional" or "company" || IsDemoProfessional(u)));
if (seedCatalog)
    dataChanged |= EnsureDemoProfessionals(liveData, app.Environment.ContentRootPath, demoMode);
if (demoMode)
    dataChanged |= EnsureDemoCompanies(liveData, demoMode);
if (demoMode)
{
    dataChanged |= EnsureDemoLoginAccounts(liveData);
    dataChanged |= EnsureDemoReviewerAccounts(liveData);
}
dataChanged |= ConvertLegacyOfferPricesToEuro(liveData);
dataChanged |= EnsureAdminAccount(liveData, adminPassword);
adminPassword = null;
dataChanged |= EnsureProfessionalListings(liveData);
if (seedCatalog)
    dataChanged |= EnsureDemoPortfolioProjects(liveData);
if (demoMode)
{
    dataChanged |= EnsureDemoProjects(liveData);
}
if (dataChanged) SaveData(dbFactory, liveData);

var sessions = new SessionStore(TimeProvider.System);
var attempts = new LoginAttempts(TimeProvider.System);
var challenge = new LoginChallenge(app.Configuration, app.Services.GetRequiredService<IHttpClientFactory>());
var dummyHash = HashPassword(Convert.ToHexString(RandomNumberGenerator.GetBytes(32)));
var hostedDemo = !demoMode && app.Configuration.GetValue<bool>("STROIHUB_DEMO_LOGIN");
var samplePasswords = new Dictionary<string, string>();
byte[]? sampleSnapshot = null;
if (hostedDemo)
{
    // Build exclusively from fixtures. Only public profile IDs are shared with the catalog
    // so a link selected before login still opens the corresponding example afterwards.
    var sample = new SampleData();
    EnsureDemoProfessionals(sample, contentRoot, enableLogin: false);
    foreach (var person in sample.Users)
    {
        var existing = liveData.Users.FirstOrDefault(u => u.Email == person.Email && u.Role == "professional");
        if (existing is null) continue;
        foreach (var listing in sample.Listings.Where(l => l.UserId == person.Id))
            listing.UserId = existing.Id;
        person.Id = existing.Id;
    }
    EnsureDemoLoginAccounts(sample);
    EnsureDemoPortfolioProjects(sample);
    EnsureDemoProjects(sample);
    sample.Projects.Single().ProfessionalId = sample.Users.Single(u => u.Email == "master@stroihub.bg").Id;
    sample.Users.Add(new User { Id = Guid.NewGuid().ToString("N"), Email = "admin@stroihub.bg",
        Name = "Тестов администратор", Role = "admin", CreatedAt = DateTimeOffset.UtcNow });
    samplePasswords["client@stroihub.bg"] = sample.Users.Single(u => u.Role == "client").Password;
    samplePasswords["master@stroihub.bg"] = HashPassword("Master123!");
    samplePasswords["admin@stroihub.bg"] = "v2.jQi7oo8FZ/BWPMWUkTlgRA==.2NKusGnjcSM2eeNY11WhQSDzXQZ0ZjuRvvVUbp3OZYk=";
    foreach (var person in sample.Users) person.Password = "disabled";
    sampleSnapshot = JsonSerializer.SerializeToUtf8Bytes(sample);
}

app.MapGet("/health", () => Results.Ok(new { status = "ok" }));
app.MapGet("/api/service-categories", (HttpRequest httpRequest) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    lock (dataLock)
    {
        var categories = data.ServiceCategories
            .OrderBy(category => category.Name)
            .Select(category => new
            {
                category.Id,
                category.Name,
                subcategories = category.Subcategories.OrderBy(name => name).ToArray()
            })
            .ToList();
        return Results.Ok(categories);
    }
});
app.MapGet("/", () => Results.Redirect("/index.html"));
app.MapGet("/professional-profile", (HttpRequest request) =>
{
    var data = sessions.DataFor(request, liveData);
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
WebSecurity.Configure(app, sessions);

app.MapPost("/api/auth/register", (RegisterRequest request, HttpRequest httpRequest) =>
{
    var data = liveData;
    var isProfessional = request.Role is "professional" or "company";
    if (request.Role == "company" && (request.Name?.Trim().Length is null or < 2 ||
        request.CompanyEik is not { Length: 9 } || !request.CompanyEik.All(char.IsAsciiDigit) ||
        !request.RepresentsCompany))
        return Results.BadRequest(new { message = "Въведи име и 9-цифрен ЕИК и потвърди, че представляваш фирмата." });
    if (!IsValidEmail(request.Email) || ReservedEmail(request.Email.Trim().ToLowerInvariant()))
        return Results.BadRequest(new { message = "Въведи валиден имейл адрес с домейн, например name@example.com." });
    if (request.Password is null || !IsValidPassword(request.Password))
        return Results.BadRequest(new { message = "Паролата трябва да е 15–128 символа и да съдържа главна и малка буква и поне една цифра." });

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
             request.Categories.Any(category =>
                 !IsProfessionalCategory(category) &&
                 data.ServiceCategories.All(candidate => !candidate.Name.Equals(category.Trim(), StringComparison.OrdinalIgnoreCase)) &&
                 !category.Equals(request.ProposedCategory?.Trim(), StringComparison.OrdinalIgnoreCase)) ||
             request.Services.Any(service =>
                 string.IsNullOrWhiteSpace(service) || service.Trim().Length > 100 ||
                 (!request.Categories.Any(category =>
                     IsServiceInCategory(category, service)) &&
                  !service.Equals(request.ProposedSubcategory?.Trim(), StringComparison.OrdinalIgnoreCase))) ||
             request.Categories.Distinct(StringComparer.Ordinal).Count() != request.Categories.Count ||
             request.Services.Distinct(StringComparer.Ordinal).Count() != request.Services.Count ||
             request.Experience is null or < 0 or > 70 ||
             string.IsNullOrWhiteSpace(request.ProfileDescription) ||
             request.ProfileDescription.Trim().Length is < 20 or > 600 ||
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
            CompanyEik = request.Role == "company" ? request.CompanyEik : null,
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
            WorkPreference = "",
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
        AddCategoryProposalIfNeeded(data, user.Id,
            request.ProposedCategory, request.ProposedSubcategory, request.PrimaryCategory);
        if (request.ProposedSubcategories is { Count: > 0 })
        {
            for (var index = 0; index < request.ProposedSubcategories.Count; index++)
            {
                var parent = request.ProposedSubcategoryCategories is not null && request.ProposedSubcategoryCategories.Count > index
                    ? request.ProposedSubcategoryCategories[index]
                    : request.PrimaryCategory;
                AddCategoryProposalIfNeeded(data, user.Id, null, request.ProposedSubcategories[index], parent);
            }
        }
        SaveData(dbFactory, data);
        sessions.Start(httpRequest, user, false);
        return LoginResult(user);
    }
});

app.MapGet("/api/account/calendar", (HttpRequest request) =>
{
    var userId = sessions.Get(request);
    if (userId is null) return Results.Unauthorized();
    var data = sessions.DataFor(request, liveData);
    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(u => u.Id == userId);
        if (user is null || user.Role is not ("professional" or "company")) return Results.StatusCode(403);
        return Results.Ok(CalendarView(data, user));
    }
});

app.MapPost("/api/account/calendar", (HttpRequest request, CalendarChange change) =>
{
    var userId = sessions.Get(request);
    if (userId is null) return Results.Unauthorized();
    var data = sessions.DataFor(request, liveData);
    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(u => u.Id == userId);
        if (user is null || user.Role is not ("professional" or "company")) return Results.StatusCode(403);
        var rules = CalendarRules.Read(user);
        if (change.Weekly is not null)
        {
            if (change.Weekly.Length > 7 || change.Weekly.Any(day => day is < 0 or > 6) || change.Off is not null)
                return Results.BadRequest(new { message = "Избери валидни дни от седмицата." });
            rules.Weekly = change.Weekly.ToHashSet();
        }
        else
        {
            if (change.Off is null || change.Start < DateOnly.FromDateTime(DateTime.Today) ||
                change.End < change.Start || change.End > GetLatestSelectableDate())
                return Results.BadRequest(new { message = "Избери валиден период от днес до края на разрешения срок." });
            if (change.Off.Value && CalendarJobs(data, user).Any(job => job.Start <= change.End && job.End >= change.Start))
                return Results.Conflict(new { message = "В периода има уговорка с клиент. Избери други дни." });

            for (var date = change.Start; date <= change.End; date = date.AddDays(1))
            {
                rules.Off.Remove(date);
                rules.Working.Remove(date);
                if (change.Off.Value) rules.Off.Add(date);
                else if (rules.Weekly.Contains((int)date.DayOfWeek)) rules.Working.Add(date);
            }
        }
        var previous = user.DaysOff;
        user.DaysOff = JsonSerializer.Serialize(rules);
        try { SaveData(dbFactory, data); }
        catch { user.DaysOff = previous; throw; }
        return Results.Ok(CalendarView(data, user));
    }
});

app.MapGet("/api/account/incoming-requests", (HttpRequest httpRequest) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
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
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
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
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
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
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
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
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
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
        if (data.PortfolioProjects.Count(p => p.UserId == userId) >= Plans.State(user).Limit)
            return Results.BadRequest(new { message = "Достигна лимита на портфолиото. Виж „Моят абонамент“ за повече места." });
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
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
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
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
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

app.MapPost("/api/auth/login", async (LoginRequest request, HttpRequest httpRequest) =>
{
    var data = liveData;
    if (string.IsNullOrWhiteSpace(request.Email) || request.Email.Length > 254 || request.Password is not { Length: > 0 and <= 128 })
        return InvalidLogin();
    var email = request.Email.Trim().ToLowerInvariant();
    var remaining = attempts.Remaining(email);
    if (remaining > 0) return LoginBlocked(httpRequest, remaining);
    var checkedChallenge = challenge.Enabled && attempts.Suspicious(email);
    if (checkedChallenge && !await challenge.VerifyAsync(request.Challenge, httpRequest.HttpContext.RequestAborted))
        return challenge.Required();

    IResult Fail()
    {
        var delay = attempts.Fail(email);
        if (delay > 0) return LoginBlocked(httpRequest, delay);
        return challenge.Enabled && attempts.Suspicious(email) ? challenge.Required() : InvalidLogin();
    }

    User? user;
    string stored;
    lock (dataLock)
    {
        user = data.Users.FirstOrDefault(candidate => candidate.Email == email);
        stored = user?.Password ?? dummyHash;
    }
    // Password derivation is expensive. Do not hold the shared application lock during it.
    var sampleLogin = samplePasswords.TryGetValue(email, out var samplePassword) &&
        VerifyPassword(request.Password, samplePassword);
    var valid = !sampleLogin && VerifyPassword(request.Password, stored);
    var upgrade = valid && !stored.StartsWith("v2.", StringComparison.Ordinal) ? HashPassword(request.Password) : null;
    lock (dataLock)
    {
        remaining = attempts.Remaining(email);
        if (remaining > 0) return LoginBlocked(httpRequest, remaining);
        if (challenge.Enabled && !checkedChallenge && attempts.Suspicious(email)) return challenge.Required();
        if (sampleLogin)
        {
            var sample = JsonSerializer.Deserialize<SampleData>(sampleSnapshot!)!;
            var visitor = sample.Users.Single(u => u.Email == email);
            attempts.Clear(email);
            sessions.Start(httpRequest, visitor, false, sample);
            return LoginResult(visitor, true);
        }
        if (!valid || user is null || user.Password != stored || user.Email != email || !data.Users.Contains(user) ||
            (!demoMode && DemoEmail(email)) ||
            (user.Role == "admin" && (email != "admin@stroihub.bg" || !stored.StartsWith("v2.", StringComparison.Ordinal))))
            return Fail();

        if (user.Role == "admin" && useLocalSetup && OperatingSystem.IsWindows())
            LocalAdmin.FinishSetup();
        attempts.Clear(email);
        if (upgrade is not null)
        {
            user.Password = upgrade;
            SaveData(dbFactory, data);
        }
        sessions.Start(httpRequest, user, request.Remember);
        return LoginResult(user);
    }
});

app.MapPost("/api/auth/logout", (HttpRequest httpRequest) =>
{
    sessions.End(httpRequest);
    return Results.Ok();
});

app.MapGet("/api/account/session", () => Results.NoContent());

app.MapGet("/api/plans", () => Results.Ok(Plans.Offers));

IResult ManagePlan(HttpRequest request, PlanChoice? choice)
{
    var data = sessions.DataFor(request, liveData);
    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(u => u.Id == sessions.Get(request));
        if (user?.Role is not ("professional" or "company")) return Results.StatusCode(403);
        if (choice == null) return Results.Ok(Plans.Account(user, data));
        return Plans.Change(user, choice, data, () => SaveData(dbFactory, data));
    }
}

app.MapGet("/api/account/plan", (HttpRequest request) => ManagePlan(request, null));
app.MapPost("/api/account/plan", (HttpRequest request, PlanChoice choice) => ManagePlan(request, choice));
app.MapGet("/api/admin/revenue", (HttpRequest request) =>
{
    var data = sessions.DataFor(request, liveData);
    if (!IsAdminUser(data, sessions, dataLock, request)) return Results.StatusCode(403);
    lock (dataLock) return Results.Ok(Plans.Report(data));
});

app.MapGet("/api/account", (HttpRequest httpRequest) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
    if (userId is null) return Results.Unauthorized();
    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
        if (user is null) return Results.NotFound(new { message = "Профилът не е намерен." });
        return Results.Ok(new { user = new { user.Id, user.Name, user.Email, user.Role, user.Phone, user.City, user.ProfilePhoto, user.ProfileDescription, user.Experience, user.CompanyEik, user.PrimaryCategory, isDemoSession = data is SampleData } });
    }
});

app.MapPut("/api/account", (HttpRequest httpRequest, AccountUpdateRequest request) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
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
        if (email != user.Email && (ReservedEmail(email) || ReservedEmail(user.Email) || user.Role == "admin"))
            return Results.BadRequest(new { message = "Този имейл е запазен за служебен профил." });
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
        return Results.Ok(new { user = new { user.Id, user.Name, user.Email, user.Role, user.Phone, user.City, user.ProfilePhoto, user.ProfileDescription, user.Experience, user.CompanyEik, user.PrimaryCategory, isDemoSession = data is SampleData } });
    }
});

app.MapGet("/api/professionals", (HttpRequest httpRequest, string? service, string? city) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    lock (dataLock)
    {
        var profiles = data.Users
            .Where(user => user.Role is "professional" or "company")
            .Select(user =>
            {
                var membership = Plans.State(user);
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
                    plan = membership.Plan?.Name, promoted = membership.BoostEnd != null,
                    profilePhoto = user.ProfilePhoto,
                    isDemo = IsDemoProfessional(user),
                    service = string.Join(" · ", services),
                    services,
                    serviceCategories,
                    title = firstListing?.Title ?? user.PrimaryCategory,
                    city = user.City,
                    description = user.ProfileDescription,
                    reviews = GetProfileReviews(data, user),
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

app.MapGet("/api/professionals/{userId}", (HttpRequest httpRequest, string userId) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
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
        return Results.Ok(new { id = user.Id, name = user.Name, role = user.Role, companyEik = user.CompanyEik, plan = Plans.State(user).Plan?.Name, isDemo = IsDemoProfessional(user), city = user.City, cities = GetProfessionalCities(user, professionalListings), busyDates = GetProfessionalBusyDates(data, user).Select(date => date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture)).ToList(), region = user.Region, additionalCities = user.AdditionalCities, description = user.ProfileDescription, experience = user.Experience, primaryCategory = user.PrimaryCategory, categories = user.Categories, services = user.Services, workPreference = user.Role == "company" ? "" : user.WorkPreference, professionalLink = user.ProfessionalLink, profilePhoto = user.ProfilePhoto, portfolioPhotos = user.PortfolioPhotos, reviews = GetProfileReviews(data, user), listings, portfolio });
    }
});

app.MapGet("/api/account/export", (HttpRequest request) =>
{
    var data = sessions.DataFor(request, liveData);
    var id = sessions.Get(request);
    lock (dataLock)
    {
        var u = data.Users.FirstOrDefault(x => x.Id == id);
        if (u is null) return Results.Unauthorized();
        // Explicit allowlist. Never serialize the User entity or another client's inquiry.
        var export = new
        {
            exportedAt = DateTimeOffset.UtcNow,
            profile = new {
                u.Id, u.Name, u.Email, u.Phone, u.Role, u.CompanyEik, u.DaysOff, u.DemoOrders, u.Region, u.City, u.AdditionalCities,
                u.ProfileDescription, u.Experience, u.PrimaryCategory, u.Categories, u.Services,
                u.WorkPreference, u.ProfessionalLink, u.ProfilePhoto, u.PortfolioPhotos,
                u.TermsAcceptedAt, u.PrivacyAcceptedAt, u.CreatedAt
            },
            requests = data.Projects.Where(p => p.UserId == id).ToArray(),
            proposals = data.Projects.Where(p => p.ProfessionalId == id)
                .Select(p => new { p.Id, p.ProposedPeriod, p.OfferedPrice, p.OfferedPriceCurrency, p.Status }).ToArray(),
            listings = data.Listings.Where(x => x.UserId == id).ToArray(),
            portfolio = data.PortfolioProjects.Where(x => x.UserId == id).ToArray(),
            favorites = data.Favorites.Where(x => x.UserId == id).Select(x => x.ProfessionalId).ToArray(),
            reviews = data.Reviews.Where(x => x.ReviewerId == id).ToArray()
        };
        return Results.File(JsonSerializer.SerializeToUtf8Bytes(export, new JsonSerializerOptions(JsonSerializerDefaults.Web)
            { WriteIndented = true }), "application/json", "stroihub-data.json");
    }
});

app.MapDelete("/api/account", (HttpRequest httpRequest) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
    if (userId is null) return Results.Unauthorized();

    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
        if (user is null) return Results.NotFound(new { message = "Профилът не е намерен." });

        if (user.Role == "admin") return Results.StatusCode(403);
        sessions.End(httpRequest);
        data.Users.Remove(user);
        data.Projects.RemoveAll(project => project.UserId == userId);
        data.Projects.RemoveAll(project => project.ProfessionalId == userId);
        data.Listings.RemoveAll(listing => listing.UserId == userId);
        data.PortfolioProjects.RemoveAll(project => project.UserId == userId);
        data.Favorites.RemoveAll(favorite => favorite.UserId == userId || favorite.ProfessionalId == userId);
        data.Reviews.RemoveAll(review => review.ReviewerId == userId || review.ProfessionalId == userId);
        sessions.Revoke(userId, data);
        SaveData(dbFactory, data);
        return Results.Ok(new { message = "Профилът и свързаните с него данни са изтрити." });
    }
});

app.MapGet("/api/account/projects", (HttpRequest httpRequest) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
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
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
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
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
    if (userId is null) return Results.Unauthorized();
    lock (dataLock)
    {
        var user = data.Users.FirstOrDefault(candidate => candidate.Id == userId);
        if (user is null) return Results.NotFound(new { message = "Профилът не е намерен." });
        if (user.Role is not ("professional" or "company")) return Results.StatusCode(StatusCodes.Status403Forbidden);
        var reviews = GetProfileReviews(data, user);
        var clientReviews = reviews.Where(review => !review.IsDemo).ToArray();
        var average = clientReviews.Length == 0 ? (double?)null : clientReviews.Average(review => review.Rating);
        return Results.Ok(new { reviews, average, realCount = clientReviews.Length, demoCount = reviews.Length - clientReviews.Length });
    }
});

app.MapPost("/api/account/reviews", (HttpRequest httpRequest, ReviewRequest request) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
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
            WorkConfirmed = request.WorkConfirmed && data is not SampleData && !project.Id.StartsWith("demo-", StringComparison.Ordinal) &&
                data.Users.Any(u => u.Id == userId && !DemoEmail(u.Email)) &&
                data.Users.Any(u => u.Id == project.ProfessionalId && !DemoEmail(u.Email)),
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
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
    if (userId is null) return Results.Unauthorized();
    lock (dataLock)
        return Results.Ok(data.Favorites.Where(favorite => favorite.UserId == userId)
            .Select(favorite => favorite.ProfessionalId).ToList());
});

app.MapPut("/api/account/favorites", (HttpRequest httpRequest, FavoritesRequest request) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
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
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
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
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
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
        AddCategoryProposalIfNeeded(data, userId, request.ProposedCategory, request.ProposedSubcategory,
            string.IsNullOrWhiteSpace(request.Category) ? request.ProposedCategory : request.Category);
        if (request.ProposedSubcategories is { Count: > 0 })
        {
            foreach (var subcategory in request.ProposedSubcategories)
                AddCategoryProposalIfNeeded(data, userId, null, subcategory,
                    string.IsNullOrWhiteSpace(request.Category) ? request.ProposedCategory : request.Category);
        }
        SyncProfessionalServices(data, userId);
        SaveData(dbFactory, data);
        return Results.Ok(new { listing.Id, listing.Service, listing.Title, listing.City, listing.Description, listing.CreatedAt });
    }
});

app.MapPut("/api/account/listings/{listingId}", (HttpRequest httpRequest, string listingId, ListingRequest request) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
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
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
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
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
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

app.MapPost("/api/reports", (ReportRequest report, HttpRequest request) =>
{
    if (!report.GoodFaith || string.IsNullOrWhiteSpace(report.Name) || report.Name.Length > 100 ||
        string.IsNullOrWhiteSpace(report.Email) || report.Email.Length > 254 ||
        !System.Net.Mail.MailAddress.TryCreate(report.Email.Trim(), out var mail) ||
        report.Reason is not ("Измама" or "Отзив" or "Лични данни" or "Авторски права" or "Друго") ||
        string.IsNullOrWhiteSpace(report.Target) || report.Target.Length > 500 ||
        string.IsNullOrWhiteSpace(report.Details) || report.Details.Trim().Length is < 10 or > 2000)
        return Results.BadRequest(new { message = "Провери полетата и потвърди добросъвестността на сигнала." });

    var data = sessions.DataFor(request, liveData);
    var item = new ContactMessage {
        Id = Guid.NewGuid().ToString("N"), CreatedAt = DateTimeOffset.UtcNow,
        Name = report.Name.Trim(), Email = mail.Address, Topic = "Сигнал · " + report.Reason,
        Message = report.Target.Trim() + "\n" + report.Details.Trim()
    };
    lock (dataLock)
    {
        data.Messages.Add(item);
        SaveData(dbFactory, data);
    }
    return Results.Ok(new { item.Id, temporary = data is SampleData });
});

app.MapGet("/api/admin/messages", (HttpRequest request) =>
{
    var data = sessions.DataFor(request, liveData);
    if (!IsAdminUser(data, sessions, dataLock, request)) return Results.StatusCode(403);
    lock (dataLock)
        return Results.Ok(data.Messages.OrderByDescending(m => m.CreatedAt)
            .Select(m => new { m.Id, m.Name, m.Email, m.Topic, m.Message, m.CreatedAt }).ToArray());
});

app.MapPatch("/api/admin/messages/{id}/resolve", (string id, HttpRequest request) =>
{
    var data = sessions.DataFor(request, liveData);
    if (!IsAdminUser(data, sessions, dataLock, request)) return Results.StatusCode(403);
    lock (dataLock)
    {
        var item = data.Messages.FirstOrDefault(m => m.Id == id);
        if (item is null) return Results.NotFound();
        if (!item.Topic.StartsWith("Разгледано · ", StringComparison.Ordinal))
        {
            item.Topic = "Разгледано · " + item.Topic;
            SaveData(dbFactory, data);
        }
        return Results.NoContent();
    }
});

app.MapDelete("/api/admin/messages/{id}", (string id, HttpRequest request) =>
{
    var data = sessions.DataFor(request, liveData);
    if (!IsAdminUser(data, sessions, dataLock, request)) return Results.StatusCode(403);
    lock (dataLock)
    {
        var item = data.Messages.FirstOrDefault(m => m.Id == id);
        if (item is null) return Results.NotFound();
        if (!item.Topic.StartsWith("Разгледано · ", StringComparison.Ordinal)) return Results.Conflict();
        data.Messages.Remove(item);
        SaveData(dbFactory, data);
        return Results.NoContent();
    }
});

app.MapPost("/api/contact", async (ContactRequest request, IConfiguration configuration, HttpRequest http) =>
{
    var data = sessions.DataFor(http, liveData);
    if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Length > 100 ||
        string.IsNullOrWhiteSpace(request.Email) || request.Email.Length > 254 || request.Topic?.Length > 120 ||
        !System.Net.Mail.MailAddress.TryCreate(request.Email.Trim(), out _) ||
        string.IsNullOrWhiteSpace(request.Message) || request.Message.Length > 4000)
        return Results.BadRequest(new { message = "Попълнете име, валиден имейл и съобщение." });

    lock (dataLock)
    {
        data.Messages.Add(new ContactMessage
        {
            Id = Guid.NewGuid().ToString("N"),
            Name = request.Name.Trim(),
            Email = request.Email.Trim(),
            Topic = "Контакт · " + (request.Topic ?? "").Trim(),
            Message = request.Message.Trim(),
            CreatedAt = DateTimeOffset.UtcNow
        });
        SaveData(dbFactory, data);
    }

    if (data is SampleData)
        return Results.Ok(new { message = "Тестово съобщение само в тази сесия. Не е изпратено до екипа." });
    if (demoMode || hostedDemo || seedCatalog)
        return Results.Ok(new { message = "Съобщението е записано за преглед в административния панел. В този режим не се изпраща имейл." });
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

app.MapPut("/api/admin/password", (HttpRequest httpRequest, AdminPasswordChangeRequest request) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    if (!IsAdminUser(data, sessions, dataLock, httpRequest))
        return Results.StatusCode(StatusCodes.Status403Forbidden);
    if (!IsValidPassword(request.Password))
        return Results.BadRequest(new { message = "Паролата трябва да е 15–128 символа, да съдържа главна и малка буква и поне една цифра." });
    lock (dataLock)
    {
        var adminId = sessions.Get(httpRequest);
        var admin = data.Users.FirstOrDefault(user => user.Id == adminId && user.Role == "admin");
        if (admin is null) return Results.NotFound(new { message = "Администраторският профил не е намерен." });
        admin.Password = HashPassword(request.Password);
        SaveData(dbFactory, data);
        if (OperatingSystem.IsWindows()) LocalAdmin.FinishSetup();
        return Results.Ok(new { message = "Администраторската парола беше сменена." });
    }
});

app.MapGet("/api/admin/summary", (HttpRequest httpRequest) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    var userId = sessions.Get(httpRequest);
    if (!IsAdminUser(data, sessions, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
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

app.MapGet("/api/admin/category-proposals", (HttpRequest httpRequest) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    if (!IsAdminUser(data, sessions, dataLock, httpRequest))
        return Results.StatusCode(StatusCodes.Status403Forbidden);
    lock (dataLock)
    {
        var proposals = data.ServiceCategoryProposals
            .OrderByDescending(proposal => proposal.CreatedAt)
            .Select(proposal => new
            {
                proposal.Id,
                proposal.Type,
                proposal.Name,
                proposal.ParentCategory,
                proposal.Status,
                proposal.CreatedAt,
                proposal.ReviewedAt,
                SimilarNames = data.ServiceCategories
                    .SelectMany(category => new[] { category.Name }.Concat(category.Subcategories)
                        .Select(name => new { Category = category.Name, Name = name }))
                    .Where(candidate =>
                        candidate.Name.Contains(proposal.Name, StringComparison.OrdinalIgnoreCase) ||
                        proposal.Name.Contains(candidate.Name, StringComparison.OrdinalIgnoreCase))
                    .Select(candidate => candidate.Category == candidate.Name
                        ? candidate.Name
                        : candidate.Category + " / " + candidate.Name)
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .Take(5)
                    .ToArray(),
                SubmittedBy = data.Users.FirstOrDefault(user => user.Id == proposal.SubmittedByUserId)?.Name ?? "Неизвестен профил"
            })
            .ToList();
        return Results.Ok(proposals);
    }
});

app.MapPut("/api/admin/category-proposals/{proposalId}", (HttpRequest httpRequest, string proposalId, CategoryProposalUpdate request) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    if (!IsAdminUser(data, sessions, dataLock, httpRequest))
        return Results.StatusCode(StatusCodes.Status403Forbidden);
    lock (dataLock)
    {
        var proposal = data.ServiceCategoryProposals.FirstOrDefault(candidate => candidate.Id == proposalId);
        if (proposal is null) return Results.NotFound(new { message = "Предложението не е намерено." });
        if (string.IsNullOrWhiteSpace(request.Name) || request.Name.Trim().Length > 100)
            return Results.BadRequest(new { message = "Въведете валидно име." });
        proposal.Name = request.Name.Trim();
        if (proposal.Type == "subcategory")
            proposal.ParentCategory = request.ParentCategory?.Trim() ?? proposal.ParentCategory;
        SaveData(dbFactory, data);
        return Results.Ok(new { message = "Предложението е редактирано." });
    }
});

app.MapPost("/api/admin/category-proposals/{proposalId}/approve", (HttpRequest httpRequest, string proposalId) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    if (!IsAdminUser(data, sessions, dataLock, httpRequest))
        return Results.StatusCode(StatusCodes.Status403Forbidden);
    lock (dataLock)
    {
        var proposal = data.ServiceCategoryProposals.FirstOrDefault(candidate => candidate.Id == proposalId);
        if (proposal is null) return Results.NotFound(new { message = "Предложението не е намерено." });
        if (proposal.Status != "pending") return Results.Conflict(new { message = "Предложението вече е разгледано." });

        if (proposal.Type == "category")
        {
            var existing = data.ServiceCategories.FirstOrDefault(category =>
                category.Name.Equals(proposal.Name, StringComparison.OrdinalIgnoreCase));
            if (existing is null)
                data.ServiceCategories.Add(new OfficialServiceCategory
                {
                    Id = Guid.NewGuid().ToString("N"),
                    Name = proposal.Name,
                    Subcategories = []
                });
        }
        else
        {
            var parent = data.ServiceCategories.FirstOrDefault(category =>
                category.Name.Equals(proposal.ParentCategory, StringComparison.OrdinalIgnoreCase));
            if (parent is null)
            {
                parent = new OfficialServiceCategory
                {
                    Id = Guid.NewGuid().ToString("N"),
                    Name = proposal.ParentCategory,
                    Subcategories = []
                };
                data.ServiceCategories.Add(parent);
            }
            if (parent.Subcategories.All(name => !name.Equals(proposal.Name, StringComparison.OrdinalIgnoreCase)))
                parent.Subcategories.Add(proposal.Name);
        }
        proposal.Status = "approved";
        proposal.ReviewedAt = DateTimeOffset.UtcNow;
        SaveData(dbFactory, data);
        return Results.Ok(new { message = "Предложението е одобрено и добавено към официалния списък." });
    }
});

app.MapPost("/api/admin/category-proposals/{proposalId}/reject", (HttpRequest httpRequest, string proposalId) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    if (!IsAdminUser(data, sessions, dataLock, httpRequest))
        return Results.StatusCode(StatusCodes.Status403Forbidden);
    lock (dataLock)
    {
        var proposal = data.ServiceCategoryProposals.FirstOrDefault(candidate => candidate.Id == proposalId);
        if (proposal is null) return Results.NotFound(new { message = "Предложението не е намерено." });
        if (proposal.Status != "pending") return Results.Conflict(new { message = "Предложението вече е разгледано." });
        proposal.Status = "rejected";
        proposal.ReviewedAt = DateTimeOffset.UtcNow;
        SaveData(dbFactory, data);
        return Results.Ok(new { message = "Предложението е отхвърлено." });
    }
});

app.MapGet("/api/admin/users", (HttpRequest httpRequest) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    if (!IsAdminUser(data, sessions, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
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
    var data = sessions.DataFor(httpRequest, liveData);
    var adminId = sessions.Get(httpRequest);
    if (!IsAdminUser(data, sessions, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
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
        sessions.Revoke(userId, data);
        SaveData(dbFactory, data);
        return Results.Ok(new { message = "Потребителят е премахнат." });
    }
});

app.MapPut("/api/admin/users/{userId}", (HttpRequest httpRequest, string userId, AdminUserUpdateRequest request) =>
{
    var data = sessions.DataFor(httpRequest, liveData);
    if (!IsAdminUser(data, sessions, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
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
        if (email != user.Email && (ReservedEmail(email) || ReservedEmail(user.Email) || user.Role == "admin"))
            return Results.BadRequest(new { message = "Този имейл е запазен за служебен профил." });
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
    var data = sessions.DataFor(httpRequest, liveData);
    if (!IsAdminUser(data, sessions, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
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
    var data = sessions.DataFor(httpRequest, liveData);
    if (!IsAdminUser(data, sessions, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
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
    var data = sessions.DataFor(httpRequest, liveData);
    if (!IsAdminUser(data, sessions, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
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
    var data = sessions.DataFor(httpRequest, liveData);
    if (!IsAdminUser(data, sessions, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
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
    var data = sessions.DataFor(httpRequest, liveData);
    if (!IsAdminUser(data, sessions, dataLock, httpRequest)) return Results.StatusCode(StatusCodes.Status403Forbidden);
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

static IResult LoginResult(User user, bool isDemoSession = false) =>
    Results.Ok(new { user = new { user.Id, user.Name, user.Email, user.Role, user.Phone, user.City, user.ProfilePhoto, user.CompanyEik, user.PrimaryCategory, isDemoSession } });

static IResult InvalidLogin() =>
    Results.Json(new { message = "Невалидни данни за вход. Провери имейла, паролата и кода, ако е необходим." }, statusCode:401);

static IResult LoginBlocked(HttpRequest request, int seconds)
{
    request.HttpContext.Response.Headers.RetryAfter = seconds.ToString(CultureInfo.InvariantCulture);
    return Results.Json(new { message = $"Провери данните за вход и опитай отново след {seconds} сек." }, statusCode:429);
}

static bool DemoEmail(string email) => email.EndsWith("@example.invalid", StringComparison.OrdinalIgnoreCase) ||
    email.ToLowerInvariant() is "client@stroihub.bg" or "master@stroihub.bg" or "sofia.proicheva@stroihub.bg"
        or "maria.ivanova@stroihub.bg" or "georgi.petrov@stroihub.bg" or "elena.georgieva@stroihub.bg" or "dimitar.stoyanov@stroihub.bg";

static bool ReservedEmail(string email) => email == "admin@stroihub.bg" || DemoEmail(email);

static bool EnsureAdminAccount(AppData data, string? password)
{
    const string email = "admin@stroihub.bg";
    var admin = data.Users.FirstOrDefault(user => user.Email.Equals(email, StringComparison.OrdinalIgnoreCase));
    if (admin is not null && admin.Role != "admin")
        throw new InvalidOperationException("Reserved admin email belongs to a non-admin account.");
    // Only provision a new or legacy administrator. Preserve an existing password hash.
    if (admin?.Password.StartsWith("v2.", StringComparison.Ordinal) == true) return false;
    if (string.IsNullOrEmpty(password))
    {
        if (admin is null || admin.Password == "disabled") return false;
        admin.Password = "disabled";
        return true;
    }
    if (!IsValidPassword(password)) throw new InvalidOperationException("Invalid admin bootstrap password.");
    if (admin is null)
    {
        admin = new User { Id = Guid.NewGuid().ToString("N"), Email = email, Name = "Администратор",
            Role = "admin", CreatedAt = DateTimeOffset.UtcNow };
        data.Users.Add(admin);
    }
    admin.Password = HashPassword(password);
    return true;
}

static bool EnsureDemoProjects(AppData data)
{
    if (data.Projects.Any(project => project.Id == "demo-project-01")) return false;
    var client = data.Users.FirstOrDefault(user => user.Email.Equals("client@stroihub.bg", StringComparison.OrdinalIgnoreCase));
    if (client is null) return false;
    var professional = data.Users.FirstOrDefault(user =>
        IsDemoProfessional(user) && user.Name.Equals("Милен Стоянов", StringComparison.OrdinalIgnoreCase));
    if (professional is null) return false;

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

static bool IsAdminUser(AppData data, SessionStore sessions, object dataLock, HttpRequest request)
{
    var userId = sessions.Get(request);
    if (userId is null) return false;
    lock (dataLock) return data.Users.Any(user => user.Id == userId && user.Role == "admin");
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
                    project?.City ?? "",
                    review.WorkConfirmed && !IsDemoReview(review) && project?.Status == "Приключено" &&
                        project.UserId == reviewer.Id && project.ProfessionalId == professionalId);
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

static PublishedReview[] GetDemoReviews(User professional)
{
    if (!TryGetDemoProfileNumber(professional, out var number))
        return [];

    DemoReviewSeed[] samples = number switch
    {
        1 => [new("Ралица Тодорова", 5, "Боядиса хола за два дни. Покри паркета и не остана нито капка боя по него.", true),
              new("Борис Колев", 2, "Цветът стана както го искахме, но останаха петна по паркета. Наложи се да ги чистим сами.", true)],
        2 => [new("Никола Маринов", 3, "Стените са гладки, но на две места около вратата личат ръбове. Върна се да ги оправи след седмица.", true)],
        3 => [new("Елена Петрова", 5, "Направи две проби на стената, за да видим как стои мазилката на дневна светлина."),
              new("Виктор Илиев", 1, "Мазилката в хола се напука още първата седмица. Изпратих снимки, но не получих отговор.", true)],
        4 => [new("Мартин Георгиев", 5, "Откри защо пада предпазителят в кухнята и смени повредения кабел още същия ден.", true)],
        5 => [new("Десислава Николова", 5, "Монтира трите лампи над острова на еднаква височина. Вечер светлината е много приятна.", true),
              new("Пламен Стоянов", 4, "Дойде малко по-късно, но се обади предварително. Монтира аплиците и провери всички ключове.")],
        6 => [new("Силвия Димова", 2, "Контактите бяха сменени, но рамките останаха накриво и около тях имаше отчупена мазилка.", true)],
        7 => [new("Виктор Илиев", 5, "Подмени тръбите под мивката. След седмица ползване шкафът е напълно сух.", true),
              new("Анна Христова", 3, "Тръбите вече не текат. Цената обаче се оказа по-висока от уговорената и го разбрах чак накрая.", true)],
        8 => [new("Борис Колев", 4, "Наложи се да купим друг сифон, но до вечерта мивката и смесителят бяха монтирани.")],
        9 => [new("Мира Василева", 5, "Отпуши канала в банята и вече водата се оттича веднага.", true),
              new("Явор Попов", 2, "Водата се оттичаше добре само два дни. После се наложи повторно отпушване.", true)],
        10 => [new("Калина Ангелова", 1, "След монтажа едната врата на гардероба не се затваряше. Изчаках две уговорени посещения за поправка, но никой не дойде.")],
        11 => [new("Румен Николов", 5, "Монтира четири интериорни врати. Нито една не опира в новия под.", true),
               new("Надя Павлова", 4, "Изчакахме допълнителен перваз за едната врата. Върна се веднага след доставката и я довърши.", true)],
        12 => [new("Ваня Димитрова", 3, "Плотът пасна добре, но две от чекмеджетата заяждаха. Регулираха ги при второ посещение.")],
        13 => [new("Иван Недев", 5, "Иззида преградната стена и остави точния отвор за касата на вратата.", true),
               new("Марина Атанасова", 2, "Зидът е готов, но горният ред е видимо неравен. Наложи се да търся друг човек за поправка.", true)],
        14 => [new("Асен Петков", 4, "Изместихме бетонирането заради дъжда. Площадката пред гаража стана равна и без локви.", true)],
        15 => [new("Дарина Йорданова", 5, "Преди изливането на основите за пристройката премерихме заедно всички размери по проекта.", true),
               new("Петър Илиев", 4, "Основите са готови и съм доволен от работата. Щеше да е полезно да знам по-рано за промяната в графика.", true)],
        16 => [new("Теодора Иванова", 3, "Плочките са подредени добре, но около сифона остава малка локва след къпане.", true)],
        17 => [new("Нина Костова", 5, "Ламинатът в двете стаи е подреден в една посока. Преходът при вратата почти не се забелязва.", true),
               new("Андрей Петров", 1, "Ламинатът се надигна до вратата след седмица. Уговорихме оглед, но майсторът не дойде.", true)],
        18 => [new("Емил Христов", 4, "Кутията за тръбите стана добре. Поисках по-голям отвор за водомерите и го коригира още същия ден.")],
        19 => [new("Росица Михайлова", 2, "След смяната на дограмата още духа от долния ъгъл. Чакам да се върнат за регулиране.", true),
               new("Димо Русев", 5, "Монтира новия прозорец в кухнята и прибра старата рамка за извозване.")],
        20 => [new("Снежана Тодорова", 4, "Остъкляването отне ден повече от предвиденото. След първия силен дъжд терасата остана суха.", true)],
        21 => [new("Христина Колева", 3, "Два от комарниците прилегнаха добре. Третият беше с грешен размер и чакахме десет дни за смяна.", true),
               new("Любо Георгиев", 5, "Поръчахме мрежа за балконската врата. Отваря се лесно и се затваря сама.", true)],
        22 => [new("Галина Маринова", 1, "След почистването по шкафовете и в релсите на прозорците имаше строителен прах. Почистих ги отново сама.", true)],
        23 => [new("Веселин Стоянов", 5, "Поръчах основно почистване преди нанасяне. Фурната и абсорбаторът изглеждаха като нови."),
               new("Ирина Вълчева", 2, "Фурната беше добре почистена, но по плочките и в шкафовете останаха мазни петна.", true)],
        24 => [new("Кирил Симеонов", 5, "Изми високите прозорци в дневната от двете страни. Дори на слънце няма следи по стъклата.", true)],
        _ => []
    };

    return samples.Select((sample, index) => new PublishedReview(
        sample.Author, "", sample.Rating, sample.Comment,
        new DateTimeOffset(2026, 11, 5 + number, 12, 0, 0, TimeSpan.FromHours(2)).AddDays(-10 * index),
        true, professional.Services.FirstOrDefault() ?? professional.PrimaryCategory, professional.City,
        DemoWorkConfirmed: sample.Confirmed
    )).ToArray();
}

static AppData LoadData(
    IDbContextFactory<StroiHubDbContext> dbFactory,
    string legacyDataPath)
{
    using var db = dbFactory.CreateDbContext();
    db.Database.EnsureCreated();
    if (db.Database.IsSqlite())
    {
        if (db.Database.SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM pragma_table_info('Users') WHERE name = 'CompanyEik'").Single() == 0)
            db.Database.ExecuteSqlRaw("ALTER TABLE Users ADD COLUMN CompanyEik TEXT NULL");
    }
    else
        db.Database.ExecuteSqlRaw("IF COL_LENGTH(N'dbo.Users', N'CompanyEik') IS NULL ALTER TABLE [dbo].[Users] ADD [CompanyEik] nvarchar(9) NULL");
    if (db.Database.IsSqlite())
    {
        if (db.Database.SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM pragma_table_info('Users') WHERE name = 'DemoOrders'").Single() == 0)
            db.Database.ExecuteSqlRaw("ALTER TABLE Users ADD COLUMN DemoOrders TEXT NULL");
    }
    else
        db.Database.ExecuteSqlRaw("IF COL_LENGTH(N'dbo.Users', N'DemoOrders') IS NULL ALTER TABLE [dbo].[Users] ADD [DemoOrders] nvarchar(max) NULL");
    if (db.Database.IsSqlite())
    {
        if (db.Database.SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM pragma_table_info('Users') WHERE name = 'DaysOff'").Single() == 0)
            db.Database.ExecuteSqlRaw("ALTER TABLE Users ADD COLUMN DaysOff TEXT NULL");
    }
    else
        db.Database.ExecuteSqlRaw("IF COL_LENGTH(N'dbo.Users', N'DaysOff') IS NULL ALTER TABLE [dbo].[Users] ADD [DaysOff] nvarchar(max) NULL");
    EnsureProjectOfferColumns(db);
    EnsurePortfolioDetailsColumns(db);
    EnsureReviewsTable(db);
    EnsureServiceCatalogTables(db);
    db.Database.SetCommandTimeout(TimeSpan.FromMinutes(2));
    var data = new AppData
    {
        Users = db.Users.AsNoTracking().ToList(),
        Projects = db.Projects.AsNoTracking().ToList(),
        Listings = db.Listings.AsNoTracking().ToList(),
        PortfolioProjects = db.PortfolioProjects.AsNoTracking().ToList(),
        Messages = db.Messages.AsNoTracking().ToList(),
        Favorites = db.Favorites.AsNoTracking().ToList(),
        Reviews = db.Reviews.AsNoTracking().ToList(),
        ServiceCategories = db.ServiceCategories.AsNoTracking().ToList(),
        ServiceCategoryProposals = db.ServiceCategoryProposals.AsNoTracking().ToList()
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

static void EnsureServiceCatalogTables(StroiHubDbContext db)
{
    if (db.Database.IsSqlite())
    {
        db.Database.ExecuteSqlRaw("""
            CREATE TABLE IF NOT EXISTS "ServiceCategories" (
              "Id" TEXT NOT NULL CONSTRAINT "PK_ServiceCategories" PRIMARY KEY,
              "Name" TEXT NOT NULL,
              "Subcategories" TEXT NOT NULL
            );
            """);
        db.Database.ExecuteSqlRaw("""
            CREATE TABLE IF NOT EXISTS "ServiceCategoryProposals" (
              "Id" TEXT NOT NULL CONSTRAINT "PK_ServiceCategoryProposals" PRIMARY KEY,
              "Type" TEXT NOT NULL,
              "Name" TEXT NOT NULL,
              "ParentCategory" TEXT NOT NULL,
              "SubmittedByUserId" TEXT NOT NULL,
              "Status" TEXT NOT NULL,
              "CreatedAt" TEXT NOT NULL,
              "ReviewedAt" TEXT NULL
            );
            """);
    }
    else
    {
        db.Database.ExecuteSqlRaw("""
            IF OBJECT_ID(N'[dbo].[ServiceCategories]', N'U') IS NULL
            CREATE TABLE [dbo].[ServiceCategories] (
              [Id] nvarchar(32) NOT NULL CONSTRAINT [PK_ServiceCategories] PRIMARY KEY,
              [Name] nvarchar(100) NOT NULL,
              [Subcategories] nvarchar(max) NOT NULL
            );
            IF OBJECT_ID(N'[dbo].[ServiceCategoryProposals]', N'U') IS NULL
            CREATE TABLE [dbo].[ServiceCategoryProposals] (
              [Id] nvarchar(32) NOT NULL CONSTRAINT [PK_ServiceCategoryProposals] PRIMARY KEY,
              [Type] nvarchar(20) NOT NULL,
              [Name] nvarchar(100) NOT NULL,
              [ParentCategory] nvarchar(100) NOT NULL,
              [SubmittedByUserId] nvarchar(32) NOT NULL,
              [Status] nvarchar(20) NOT NULL,
              [CreatedAt] datetimeoffset NOT NULL,
              [ReviewedAt] datetimeoffset NULL
            );
            """);
    }
}

static void EnsureReviewsTable(StroiHubDbContext db)
{
    if (db.Database.IsSqlite())
    {
        db.Database.ExecuteSqlRaw(
            "CREATE TABLE IF NOT EXISTS \"Reviews\" (\"Id\" TEXT NOT NULL CONSTRAINT \"PK_Reviews\" PRIMARY KEY, \"ProjectId\" TEXT NOT NULL, \"ProfessionalId\" TEXT NOT NULL, \"ReviewerId\" TEXT NOT NULL, \"Rating\" INTEGER NOT NULL, \"Comment\" TEXT NOT NULL, \"CreatedAt\" TEXT NOT NULL)");
        db.Database.ExecuteSqlRaw(
            "CREATE UNIQUE INDEX IF NOT EXISTS \"IX_Reviews_ProjectId\" ON \"Reviews\" (\"ProjectId\")");
        if (db.Database.SqlQueryRaw<int>("SELECT COUNT(*) AS Value FROM pragma_table_info('Reviews') WHERE name = 'WorkConfirmed'").Single() == 0)
            db.Database.ExecuteSqlRaw("ALTER TABLE Reviews ADD COLUMN WorkConfirmed INTEGER NOT NULL DEFAULT 0");
        return;
    }

    db.Database.ExecuteSqlRaw(
        "IF OBJECT_ID(N'[Reviews]', N'U') IS NULL CREATE TABLE [Reviews] ([Id] nvarchar(32) NOT NULL CONSTRAINT [PK_Reviews] PRIMARY KEY, [ProjectId] nvarchar(32) NOT NULL, [ProfessionalId] nvarchar(32) NOT NULL, [ReviewerId] nvarchar(32) NOT NULL, [Rating] int NOT NULL, [Comment] nvarchar(1000) NOT NULL, [CreatedAt] datetimeoffset NOT NULL)");
    db.Database.ExecuteSqlRaw(
        "IF COL_LENGTH(N'dbo.Reviews', N'WorkConfirmed') IS NULL ALTER TABLE [dbo].[Reviews] ADD [WorkConfirmed] bit NOT NULL DEFAULT 0");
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

static bool EnsureDemoProfessionals(AppData data, string contentRoot, bool enableLogin)
{
    var categoryServices = new[]
    {
        (Category:"Строителство", Services:new[]{"Зидария","Бетонови работи","Монтаж на основи"}),
        (Category:"Къртене и извозване", Services:new[]{"Къртене на стени","Къртене на баня","Извозване на отпадъци"}),
        (Category:"Покриви", Services:new[]{"Ремонт на покриви","Улуци и водосточни системи","Хидроизолация на покрив"}),
        (Category:"ВиК услуги", Services:new[]{"Смяна на тръби","Монтаж на санитария","Отпушване на канали"}),
        (Category:"Електроуслуги", Services:new[]{"Ремонт на електроинсталации","Монтаж на осветление","Монтаж на контакти"}),
        (Category:"Отопление и климатизация", Services:new[]{"Монтаж на климатици","Монтаж на радиатори","Ремонт на отопление"}),
        (Category:"Гипсокартон", Services:new[]{"Монтаж на гипсокартонени стени","Монтаж на тавани","Шумоизолационни конструкции"}),
        (Category:"Шпакловка и боядисване", Services:new[]{"Боядисване на стени","Шпакловка","Грундиране и подготовка"}),
        (Category:"Плочки и настилки", Services:new[]{"Лепене на плочки","Монтаж на ламинат","Монтаж на паркет"}),
        (Category:"Изолации", Services:new[]{"Топлоизолация","Хидроизолация","Термоизолация на фасади"}),
        (Category:"Дограма и врати", Services:new[]{"Монтаж на PVC дограма","Монтаж на входни врати","Монтаж на комарници"}),
        (Category:"Мебели и монтаж", Services:new[]{"Сглобяване на мебели","Монтаж на кухни","Монтаж на вградени елементи"}),
        (Category:"Почистване", Services:new[]{"Почистване след ремонт","Основно почистване","Почистване на прозорци"}),
        (Category:"Двор и градина", Services:new[]{"Озеленяване","Косене и подрязване","Поддържане на двор"}),
        (Category:"Сигурност и видеонаблюдение", Services:new[]{"Монтаж на камери","Монтаж на СОТ","Контрол на достъпа"}),
        (Category:"Металообработване и заваряване", Services:new[]{"Заваряване","Монтаж на огради","Метални конструкции"}),
        (Category:"Ремонт на уреди", Services:new[]{"Ремонт на перални","Ремонт на хладилници","Ремонт на фурни"}),
        (Category:"Външни конструкции", Services:new[]{"Монтаж на навеси","Изграждане на тераси","Монтаж на огради"}),
        (Category:"Изкопни работи", Services:new[]{"Изкопни канали","Изкопи за основи","Нивелиране на терен"}),
        (Category:"Дезинфекция", Services:new[]{"Дезинфекция на помещения","Дезинсекция","Дезинфекция след ремонт"})
    };
    var firstNames = new[]{"Иван","Георги","Николай","Петър","Стефан","Мартин","Димитър","Александър","Йордан","Васил","Стоян","Красимир","Калин","Росен","Тодор","Милен","Борис","Христо","Владимир","Даниел","Елена","Мария","Анна","Силвия","Дарина","Ралица","Нина","Галина","Весела","Ирина"};
    var lastNames = new[]{"Петров","Иванов","Колев","Стоянов","Георгиев","Михайлов","Димитров","Ангелов","Маринов","Василев"};
    var cities = new[]{("София","София-град"),("Пловдив","Пловдив"),("Варна","Варна"),("Бургас","Бургас"),("Плевен","Плевен"),("Русе","Русе"),("Велико Търново","Велико Търново"),("Стара Загора","Стара Загора"),("Благоевград","Благоевград"),("Шумен","Шумен")};
    var demoProfiles = Enumerable.Range(1, 60).Select(index =>
    {
        var categoryIndex = (index - 1) / 3;
        var serviceIndex = (index - 1) % 3;
        var category = categoryServices[categoryIndex];
        var city = cities[(index - 1) % cities.Length];
        var name = firstNames[(index - 1) % firstNames.Length] + " " + lastNames[(index - 1) / firstNames.Length % lastNames.Length];
        var service = category.Services[serviceIndex];
        return (Name:name, City:city.Item1, Region:city.Item2, Category:category.Category, Service:service, Experience:4 + index % 13, Photo:$"profile-{index:D2}.jpg", Description:$"Предлагам професионална услуга „{service}“ за жилища и фирми с отговорно изпълнение и ясни срокове.");
    }).ToArray();
    var changed = false;
    var demoProfileNumbers = new HashSet<int>();
    for (var index = 0; index < demoProfiles.Length; index++)
    {
        var profile = demoProfiles[index];
        const string photoPrefix = "profile-";
        var photoName = Path.GetFileNameWithoutExtension(profile.Photo);
        if (!photoName.StartsWith(photoPrefix, StringComparison.Ordinal) ||
            !int.TryParse(photoName.AsSpan(photoPrefix.Length), NumberStyles.None, CultureInfo.InvariantCulture, out var profileNumber) ||
            profileNumber is < 1 or > 60 ||
            !demoProfileNumbers.Add(profileNumber))
            throw new InvalidOperationException("Demo professional photos must map uniquely to profile-01 through profile-60.");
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
                Password = enableLogin ? HashPassword(demoPassword) : "disabled",
                Role = "professional",
                CreatedAt = DateTimeOffset.UtcNow
            };
            data.Users.Add(user);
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

    if (demoProfileNumbers.Count != 60)
        throw new InvalidOperationException("Demo professionals must include every photo mapping from profile-01 through profile-60.");

    return changed;
}

static bool EnsureDemoCompanies(AppData data, bool enableLogin)
{
    var categoryServices = new[]
    {
        ("Строителство", "Зидария"),
        ("Къртене и извозване", "Къртене на стени"),
        ("Покриви", "Ремонт на покриви"),
        ("ВиК услуги", "Монтаж на санитария"),
        ("Електроуслуги", "Монтаж на осветление"),
        ("Отопление и климатизация", "Монтаж на климатици"),
        ("Гипсокартон", "Монтаж на тавани"),
        ("Шпакловка и боядисване", "Боядисване на стени"),
        ("Плочки и настилки", "Лепене на плочки"),
        ("Изолации", "Топлоизолация"),
        ("Дограма и врати", "Монтаж на PVC дограма"),
        ("Мебели и монтаж", "Монтаж на кухни"),
        ("Почистване", "Основно почистване"),
        ("Двор и градина", "Озеленяване"),
        ("Сигурност и видеонаблюдение", "Монтаж на камери"),
        ("Металообработване и заваряване", "Метални конструкции"),
        ("Ремонт на уреди", "Ремонт на перални"),
        ("Външни конструкции", "Монтаж на навеси"),
        ("Изкопни работи", "Изкопни канали"),
        ("Дезинфекция", "Дезинфекция на помещения")
    };
    var names = new[]
    {
        "СтройДом", "Ремонт Груп", "Покрив Профи", "ВиК Сервиз",
        "ЕлектроХаус", "КлимаПро", "ГипсСтрой", "Колор Студио",
        "Плочка Мастер", "ИзоСтрой", "Дограма Про", "Мебел Монт",
        "ЧистДом", "Зелена Територия", "Сигурност 24",
        "МеталКонсулт", "Уред Сервиз", "Гардън Строй",
        "Копаем ЕООД", "Санитарно Мастер", "СтройИнженеринг",
        "ТоплоРемонт", "Вътрешни Решения", "Фасада Плюс",
        "Класик Монтаж", "Профи Ремонт", "ЕкоКлин",
        "ДомСтрой 24", "Силвър Билд", "Стандарт Строй"
    };
    var cities = new[]{("София","София-град"),("Пловдив","Пловдив"),("Варна","Варна"),("Бургас","Бургас"),("Русе","Русе"),("Плевен","Плевен"),("Велико Търново","Велико Търново"),("Стара Загора","Стара Загора"),("Благоевград","Благоевград"),("Шумен","Шумен")};
    var changed = false;

    for (var index = 1; index <= 30; index++)
    {
        var email = $"demo-company-{index:D2}@example.invalid";
        var category = categoryServices[(index - 1) % categoryServices.Length];
        var city = cities[(index - 1) % cities.Length];
        var name = names[index - 1];
        var user = data.Users.FirstOrDefault(candidate =>
            candidate.Email.Equals(email, StringComparison.OrdinalIgnoreCase));

        if (user is null)
        {
            user = new User
            {
                Id = Guid.NewGuid().ToString("N"),
                Email = email,
                Password = enableLogin ? HashPassword("Company123!") : "disabled",
                Role = "company",
                CreatedAt = DateTimeOffset.UtcNow
            };
            data.Users.Add(user);
            changed = true;
        }

        if (user.Role != "company" ||
            user.Name != name ||
            user.City != city.Item1 ||
            user.Region != city.Item2 ||
            user.CompanyEik != $"BG{100000000 + index:D9}" ||
            user.PrimaryCategory != category.Item1 ||
            !user.Categories.SequenceEqual([category.Item1]) ||
            !user.Services.SequenceEqual([category.Item2]) ||
            user.ProfilePhoto != "/images/company.svg" ||
            user.Phone != $"+359 8{index:D2} 000 000")
        {
            user.Role = "company";
            user.Name = name;
            user.City = city.Item1;
            user.Region = city.Item2;
            user.CompanyEik = $"BG{100000000 + index:D9}";
            user.PrimaryCategory = category.Item1;
            user.Categories = [category.Item1];
            user.Services = [category.Item2];
            user.ProfilePhoto = "/images/company.svg";
            user.ProfileDescription = $"Фирма, специализирана в {category.Item1.ToLowerInvariant()}. Предлага услугата {category.Item2.ToLowerInvariant()} на професионално ниво.";
            user.Phone = $"+359 8{index:D2} 000 000";
            changed = true;
        }
    }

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
        return profileNumber is >= 1 and <= 60;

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
    var tableNumber = tableNumberByProfileNumber[(profileNumber - 1) % tableNumberByProfileNumber.Length];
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
    if (demoProfessionals.Count != 60)
        throw new InvalidOperationException($"Expected 60 demo professionals, found {demoProfessionals.Count}.");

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
        var seed = projectSeeds[(profileNumber - 1) % projectSeeds.Length];
        var tableNumber = tableNumberByProfileNumber[(profileNumber - 1) % tableNumberByProfileNumber.Length];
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

static void AddCategoryProposalIfNeeded(AppData data, string userId, string? proposedCategory, string? proposedSubcategory, string? parentCategory)
{
    if (!string.IsNullOrWhiteSpace(proposedCategory))
    {
        var name = proposedCategory.Trim();
        if (data.ServiceCategories.All(category => !category.Name.Equals(name, StringComparison.OrdinalIgnoreCase)))
            AddProposal(data, "category", name, "", userId);
    }
    if (!string.IsNullOrWhiteSpace(proposedSubcategory))
    {
        var name = proposedSubcategory.Trim();
        var parent = string.IsNullOrWhiteSpace(parentCategory) ? "" : parentCategory.Trim();
        var exists = data.ServiceCategories.Any(category =>
            category.Name.Equals(parent, StringComparison.OrdinalIgnoreCase) &&
            category.Subcategories.Any(subcategory => subcategory.Equals(name, StringComparison.OrdinalIgnoreCase)));
        if (!exists)
            AddProposal(data, "subcategory", name, parent, userId);
    }
}

static void AddProposal(AppData data, string type, string name, string parentCategory, string userId)
{
    var duplicate = data.ServiceCategoryProposals.Any(proposal =>
        proposal.Status == "pending" &&
        proposal.Type == type &&
        proposal.Name.Equals(name, StringComparison.OrdinalIgnoreCase) &&
        proposal.ParentCategory.Equals(parentCategory, StringComparison.OrdinalIgnoreCase));
    if (duplicate) return;
    data.ServiceCategoryProposals.Add(new ServiceCategoryProposal
    {
        Id = Guid.NewGuid().ToString("N"),
        Type = type,
        Name = name,
        ParentCategory = parentCategory,
        SubmittedByUserId = userId,
        Status = "pending",
        CreatedAt = DateTimeOffset.UtcNow
    });
}

static bool EnsureServiceCatalog(AppData data)
{
    var seed = new (string Name, string[] Subcategories)[]
    {
        ("Строителство", ["Зидария","Бетонови работи","Монтаж на основи"]),
        ("Къртене и извозване", ["Къртене на стени","Къртене на баня","Извозване на отпадъци"]),
        ("Покриви", ["Ремонт на покриви","Улуци и водосточни системи","Хидроизолация на покрив"]),
        ("ВиК услуги", ["Смяна на тръби","Монтаж на санитария","Отпушване на канали"]),
        ("Електроуслуги", ["Ремонт на електроинсталации","Монтаж на осветление","Монтаж на контакти"]),
        ("Отопление и климатизация", ["Монтаж на климатици","Монтаж на радиатори","Ремонт на отопление"]),
        ("Гипсокартон", ["Монтаж на гипсокартонени стени","Монтаж на тавани","Шумоизолационни конструкции"]),
        ("Шпакловка и боядисване", ["Боядисване на стени","Шпакловка","Грундиране и подготовка"]),
        ("Плочки и настилки", ["Лепене на плочки","Монтаж на ламинат","Монтаж на паркет"]),
        ("Изолации", ["Топлоизолация","Хидроизолация","Термоизолация на фасади"]),
        ("Дограма и врати", ["Монтаж на PVC дограма","Монтаж на входни врати","Монтаж на комарници"]),
        ("Мебели и монтаж", ["Сглобяване на мебели","Монтаж на кухни","Монтаж на вградени елементи"]),
        ("Почистване", ["Почистване след ремонт","Основно почистване","Почистване на прозорци"]),
        ("Двор и градина", ["Озеленяване","Косене и подрязване","Поддържане на двор"]),
        ("Сигурност и видеонаблюдение", ["Монтаж на камери","Монтаж на СОТ","Контрол на достъпа"]),
        ("Металообработване и заваряване", ["Заваряване","Монтаж на огради","Метални конструкции"]),
        ("Ремонт на уреди", ["Ремонт на перални","Ремонт на хладилници","Ремонт на фурни"]),
        ("Външни конструкции", ["Монтаж на навеси","Изграждане на тераси","Монтаж на огради"]),
        ("Изкопни работи", ["Изкопни канали","Изкопи за основи","Нивелиране на терен"]),
        ("Дезинфекция", ["Дезинфекция на помещения","Дезинсекция","Дезинфекция след ремонт"])
    };
    var changed = false;
    foreach (var item in seed)
    {
        var category = data.ServiceCategories.FirstOrDefault(candidate =>
            candidate.Name.Equals(item.Name, StringComparison.OrdinalIgnoreCase));
        if (category is null)
        {
            data.ServiceCategories.Add(new OfficialServiceCategory
            {
                Id = Guid.NewGuid().ToString("N"),
                Name = item.Name,
                Subcategories = item.Subcategories.Distinct(StringComparer.Ordinal).ToList()
            });
            changed = true;
        }
        else
        {
            foreach (var subcategory in item.Subcategories)
                if (category.Subcategories.All(name => !name.Equals(subcategory, StringComparison.OrdinalIgnoreCase)))
                {
                    category.Subcategories.Add(subcategory);
                    changed = true;
                }
        }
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
    category is "Строителство" or "Къртене и извозване" or "Покриви" or "ВиК услуги" or
        "Електроуслуги" or "Отопление и климатизация" or "Гипсокартон" or
        "Шпакловка и боядисване" or "Плочки и настилки" or "Изолации" or
        "Дограма и врати" or "Мебели и монтаж" or "Почистване" or "Двор и градина" or
        "Сигурност и видеонаблюдение" or "Металообработване и заваряване" or
        "Ремонт на уреди" or "Външни конструкции" or "Изкопни работи" or "Дезинфекция";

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
    password is { Length: >= 15 and <= 128 } &&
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

static HashSet<DateOnly> DaysOff(CalendarRules rules)
{
    var today = DateOnly.FromDateTime(DateTime.Today);
    var last = GetLatestSelectableDate();
    var days = new HashSet<DateOnly>(rules.Off);
    for (var date = new DateOnly(today.Year, today.Month, 1); date <= last; date = date.AddDays(1))
        if (rules.Weekly.Contains((int)date.DayOfWeek) && !rules.Working.Contains(date))
            days.Add(date);
    return days;
}

static IEnumerable<(Project Job, DateOnly Start, DateOnly End)> CalendarJobs(AppData data, User user)
{
    var jobs = data.Projects.Where(p => p.ProfessionalId == user.Id &&
        p.Status is "Прието" or "В процес на обсъждане").ToList();
    foreach (var job in jobs)
        if (TryParsePreferredPeriod(GetProjectPeriod(job), out var start, out var end))
            yield return (job, start, end);

    if (!TryGetDemoProfileNumber(user, out var number)) yield break;
    var today = DateOnly.FromDateTime(DateTime.Today);
    var month = new DateOnly(today.Year, today.Month, 1);
    string[] names = ["Мария Петрова", "Иван Николов", "Елена Георгиева"];
    for (var m = 0; m < 2; m++, month = month.AddMonths(1))
    {
        var monday = month.AddDays((8 - (int)month.DayOfWeek) % 7);
        for (var i = 0; i < names.Length; i++)
        {
            var a = monday.AddDays(i * 7 + (number + i) % 3);
            var b = a.AddDays(1);
            if (jobs.Any(p => TryParsePreferredPeriod(GetProjectPeriod(p), out var x, out var y) && x <= b && y >= a))
                continue;
            yield return (new Project { Name = names[i], City = user.City, Service = user.Services.FirstOrDefault() ?? user.PrimaryCategory,
                Status = "Примерна уговорка" }, a, b);
        }
    }
}

static object CalendarView(AppData data, User user)
{
    var rules = CalendarRules.Read(user);
    var jobs = CalendarJobs(data, user).OrderBy(j => j.Start).ToList();
    var days = DaysOff(rules);
    days.RemoveWhere(d => jobs.Any(j => d >= j.Start && d <= j.End));
    var requests = new List<object>();
    foreach (var p in data.Projects.Where(p => p.ProfessionalId == user.Id &&
                 p.Status is "Изпратено" or "Предложение от майстора").OrderByDescending(p => p.CreatedAt))
        if (TryParsePreferredPeriod(p.PreferredPeriod, out var start, out var end))
            requests.Add(new { p.Id, p.Name, p.City, p.Service, p.Status, start, end });
    return new
    {
        today = DateOnly.FromDateTime(DateTime.Today),
        latest = GetLatestSelectableDate(),
        weekly = rules.Weekly.Order().ToArray(),
        daysOff = days.Order().ToArray(),
        specialOff = rules.Off.Where(days.Contains).Order().ToArray(),
        requests,
        jobs = jobs.Select(j => new
        {
            j.Job.Id, j.Job.Name, j.Job.City, j.Job.Service, j.Job.Status, j.Start, j.End
        }).ToArray()
    };
}

static List<DateOnly> GetProfessionalBusyDates(AppData data, User professional)
{
    var busyDates = DaysOff(CalendarRules.Read(professional));
    foreach (var (_, start, end) in CalendarJobs(data, professional))
        for (var date = start; ; date = date.AddDays(1))
        {
            busyDates.Add(date);
            if (date == end) break;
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
    "Строителство" => service is "Зидария" or "Бетонови работи" or "Монтаж на основи",
    "Къртене и извозване" => service is "Къртене на стени" or "Къртене на баня" or "Извозване на отпадъци",
    "Покриви" => service is "Ремонт на покриви" or "Улуци и водосточни системи" or "Хидроизолация на покрив",
    "ВиК услуги" => service is "Смяна на тръби" or "Монтаж на санитария" or "Отпушване на канали",
    "Електроуслуги" => service is "Ремонт на електроинсталации" or "Монтаж на осветление" or "Монтаж на контакти",
    "Отопление и климатизация" => service is "Монтаж на климатици" or "Монтаж на радиатори" or "Ремонт на отопление",
    "Гипсокартон" => service is "Монтаж на гипсокартонени стени" or "Монтаж на тавани" or "Шумоизолационни конструкции",
    "Шпакловка и боядисване" => service is "Боядисване на стени" or "Шпакловка" or "Грундиране и подготовка",
    "Плочки и настилки" => service is "Лепене на плочки" or "Монтаж на ламинат" or "Монтаж на паркет",
    "Изолации" => service is "Топлоизолация" or "Хидроизолация" or "Термоизолация на фасади",
    "Дограма и врати" => service is "Монтаж на PVC дограма" or "Монтаж на входни врати" or "Монтаж на комарници",
    "Мебели и монтаж" => service is "Сглобяване на мебели" or "Монтаж на кухни" or "Монтаж на вградени елементи",
    "Почистване" => service is "Почистване след ремонт" or "Основно почистване" or "Почистване на прозорци",
    "Двор и градина" => service is "Озеленяване" or "Косене и подрязване" or "Поддържане на двор",
    "Сигурност и видеонаблюдение" => service is "Монтаж на камери" or "Монтаж на СОТ" or "Контрол на достъпа",
    "Металообработване и заваряване" => service is "Заваряване" or "Монтаж на огради" or "Метални конструкции",
    "Ремонт на уреди" => service is "Ремонт на перални" or "Ремонт на хладилници" or "Ремонт на фурни",
    "Външни конструкции" => service is "Монтаж на навеси" or "Изграждане на тераси" or "Монтаж на огради",
    "Изкопни работи" => service is "Изкопни канали" or "Изкопи за основи" or "Нивелиране на терен",
    "Дезинфекция" => service is "Дезинфекция на помещения" or "Дезинсекция" or "Дезинфекция след ремонт",
    _ => false
};

static string[] GetServiceCategories(string service) =>
    new[]
    {
        "Строителство", "Къртене и извозване", "Покриви", "ВиК услуги",
        "Електроуслуги", "Отопление и климатизация", "Гипсокартон",
        "Шпакловка и боядисване", "Плочки и настилки", "Изолации",
        "Дограма и врати", "Мебели и монтаж", "Почистване", "Двор и градина",
        "Сигурност и видеонаблюдение", "Металообработване и заваряване",
        "Ремонт на уреди", "Външни конструкции", "Изкопни работи", "Дезинфекция"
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
    if (data is SampleData) return;
    using var db = dbFactory.CreateDbContext();
    using var transaction = db.Database.BeginTransaction();
    SyncRows(db.Users, data.Users, user => user.Id);
    SyncRows(db.Projects, data.Projects, project => project.Id);
    SyncRows(db.Listings, data.Listings, listing => listing.Id);
    SyncRows(db.PortfolioProjects, data.PortfolioProjects, project => project.Id);
    SyncRows(db.Messages, data.Messages, message => message.Id);
    SyncRows(db.Favorites, data.Favorites, favorite => (favorite.UserId, favorite.ProfessionalId));
    SyncRows(db.Reviews, data.Reviews, review => review.Id);
    SyncRows(db.ServiceCategories, data.ServiceCategories, category => category.Id);
    SyncRows(db.ServiceCategoryProposals, data.ServiceCategoryProposals, proposal => proposal.Id);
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
    var hash = Rfc2898DeriveBytes.Pbkdf2(password, salt, 600_000, HashAlgorithmName.SHA256, 32);
    return $"v2.{Convert.ToBase64String(salt)}.{Convert.ToBase64String(hash)}";
}

static bool VerifyPassword(string password, string stored)
{
    var current = stored.StartsWith("v2.", StringComparison.Ordinal);
    var parts = (current ? stored[3..] : stored).Split('.');
    if (parts.Length != 2) return false;
    try
    {
        var salt = Convert.FromBase64String(parts[0]);
        var expected = Convert.FromBase64String(parts[1]);
        if (expected.Length != 32 || salt.Length != 16) return false;
        var actual = Rfc2898DeriveBytes.Pbkdf2(password, salt, current ? 600_000 : 120_000, HashAlgorithmName.SHA256, expected.Length);
        return CryptographicOperations.FixedTimeEquals(actual, expected);
    }
    catch (FormatException) { return false; }
}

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
    bool PrivacyAccepted = false,
    string? CompanyEik = null,
    string? ProposedCategory = null,
    string? ProposedSubcategory = null,
    List<string>? ProposedSubcategories = null,
    List<string>? ProposedSubcategoryCategories = null,
    bool RepresentsCompany = false);
record LoginRequest(string Email, string Password, bool Remember = false, string? Challenge = null);
record AccountUpdateRequest(string Name, string Email, string? Phone, string? City, string? ProfileDescription, int? Experience, string? ProfilePhoto = null);
record ProjectRequest(string Name, string Description, string? Service, string? City, string? PreferredPeriod, string? ProfessionalId);
record FavoritesRequest(List<string> ProfessionalIds);
record RequestStatusUpdate(string Status);
record CalendarChange(DateOnly Start = default, DateOnly End = default, bool? Off = null, int[]? Weekly = null);

class CalendarRules
{
    public HashSet<int> Weekly { get; set; } = [0, 6];
    public HashSet<DateOnly> Off { get; set; } = [];
    public HashSet<DateOnly> Working { get; set; } = [];

    public static CalendarRules Read(User user)
    {
        if (string.IsNullOrEmpty(user.DaysOff)) return new();
        // Earlier calendars stored only an array of individual days off.
        if (user.DaysOff.StartsWith('['))
            return new() { Off = JsonSerializer.Deserialize<HashSet<DateOnly>>(user.DaysOff) ?? [] };
        return JsonSerializer.Deserialize<CalendarRules>(user.DaysOff) ?? new();
    }
}
record IncomingRequestUpdate(string Status, string? ProposedPeriod = null, decimal? OfferedPrice = null);
record ReviewRequest(string ProjectId, int Rating, string Comment, bool WorkConfirmed = false);
record PublishedReview(string Author, string AuthorPhoto, int Rating, string Comment, DateTimeOffset CreatedAt, bool IsDemo, string Service, string City, bool WorkConfirmed = false, bool DemoWorkConfirmed = false);
record DemoReviewSeed(string Author, int Rating, string Comment, bool Confirmed = false);
record PortfolioRequest(string Title, string Category, string Description, decimal? Budget, int? DurationDays, string? Image = null);
record ListingRequest(string Service, string City, string Description, string? Title, string? Category = null, string? ProposedCategory = null, string? ProposedSubcategory = null, List<string>? ProposedSubcategories = null);
record CategoryProposalUpdate(string Name, string? ParentCategory);
record AdminPasswordChangeRequest(string Password);
record AdminUserUpdateRequest(string Name, string Email, string? Phone, string? City);
record ContactRequest(string Name, string Email, string Topic, string Message);
record ReportRequest(string Name, string Email, string Reason, string Target, string Details, bool GoodFaith);
sealed class SampleData : AppData { }
class AppData
{
    public List<User> Users { get; set; } = [];
    public List<Project> Projects { get; set; } = [];
    public List<Listing> Listings { get; set; } = [];
    public List<PortfolioProject> PortfolioProjects { get; set; } = [];
    public List<ContactMessage> Messages { get; set; } = [];
    public List<Favorite> Favorites { get; set; } = [];
    public List<Review> Reviews { get; set; } = [];
    public List<OfficialServiceCategory> ServiceCategories { get; set; } = [];
    public List<ServiceCategoryProposal> ServiceCategoryProposals { get; set; } = [];
}
class User { public string? DaysOff { get; set; } public string? DemoOrders { get; set; } public string? CompanyEik { get; set; } public string Id { get; set; } = ""; public string Name { get; set; } = ""; public string Email { get; set; } = ""; public string Password { get; set; } = ""; public string Role { get; set; } = "client"; public string Phone { get; set; } = ""; public string City { get; set; } = ""; public string Region { get; set; } = ""; public string AdditionalCities { get; set; } = ""; public string PrimaryCategory { get; set; } = ""; public List<string> Categories { get; set; } = []; public List<string> Services { get; set; } = []; public string WorkPreference { get; set; } = ""; public string ProfessionalLink { get; set; } = ""; public string ProfilePhoto { get; set; } = ""; public List<string> PortfolioPhotos { get; set; } = []; public DateTimeOffset? TermsAcceptedAt { get; set; } public DateTimeOffset? PrivacyAcceptedAt { get; set; } public string ProfileDescription { get; set; } = ""; public int? Experience { get; set; } public string PasswordResetTokenHash { get; set; } = ""; public DateTimeOffset? PasswordResetExpiresAt { get; set; } public DateTimeOffset CreatedAt { get; set; } }
class Project { public string Id { get; set; } = ""; public string UserId { get; set; } = ""; public string Name { get; set; } = ""; public string Phone { get; set; } = ""; public string Description { get; set; } = ""; public string Service { get; set; } = ""; public string City { get; set; } = ""; public string PreferredPeriod { get; set; } = ""; public string ProposedPeriod { get; set; } = ""; public decimal? OfferedPrice { get; set; } public string OfferedPriceCurrency { get; set; } = "EUR"; public string ProfessionalId { get; set; } = ""; public string Status { get; set; } = "Изпратено"; public DateTimeOffset CreatedAt { get; set; } }
class Listing { public string Id { get; set; } = ""; public string UserId { get; set; } = ""; public string Service { get; set; } = ""; public string Title { get; set; } = ""; public string City { get; set; } = ""; public string Description { get; set; } = ""; public DateTimeOffset CreatedAt { get; set; } }
class PortfolioProject { public string Id { get; set; } = ""; public string UserId { get; set; } = ""; public string Title { get; set; } = ""; public string Category { get; set; } = ""; public string Description { get; set; } = ""; public decimal? Budget { get; set; } public string CompletedPeriod { get; set; } = ""; public int? DurationDays { get; set; } public string? Image { get; set; } public DateTimeOffset CreatedAt { get; set; } }
class Favorite { public string UserId { get; set; } = ""; public string ProfessionalId { get; set; } = ""; }
class Review { public bool WorkConfirmed { get; set; } public string Id { get; set; } = ""; public string ProjectId { get; set; } = ""; public string ProfessionalId { get; set; } = ""; public string ReviewerId { get; set; } = ""; public int Rating { get; set; } public string Comment { get; set; } = ""; public DateTimeOffset CreatedAt { get; set; } }
class ContactMessage { public string Id { get; set; } = ""; public string Name { get; set; } = ""; public string Email { get; set; } = ""; public string Topic { get; set; } = ""; public string Message { get; set; } = ""; public DateTimeOffset CreatedAt { get; set; } }
class OfficialServiceCategory
{
    public string Id { get; set; } = "";
    public string Name { get; set; } = "";
    public List<string> Subcategories { get; set; } = [];
}
class ServiceCategoryProposal
{
    public string Id { get; set; } = "";
    public string Type { get; set; } = "subcategory";
    public string Name { get; set; } = "";
    public string ParentCategory { get; set; } = "";
    public string SubmittedByUserId { get; set; } = "";
    public string Status { get; set; } = "pending";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? ReviewedAt { get; set; }
}

class StroiHubDbContext(DbContextOptions<StroiHubDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Project> Projects => Set<Project>();
    public DbSet<Listing> Listings => Set<Listing>();
    public DbSet<PortfolioProject> PortfolioProjects => Set<PortfolioProject>();
    public DbSet<Favorite> Favorites => Set<Favorite>();
    public DbSet<ContactMessage> Messages => Set<ContactMessage>();
    public DbSet<Review> Reviews => Set<Review>();
    public DbSet<OfficialServiceCategory> ServiceCategories => Set<OfficialServiceCategory>();
    public DbSet<ServiceCategoryProposal> ServiceCategoryProposals => Set<ServiceCategoryProposal>();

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
        
        var serviceCategories = modelBuilder.Entity<OfficialServiceCategory>();
        serviceCategories.HasKey(category => category.Id);
        serviceCategories.Property(category => category.Id).HasMaxLength(32);
        serviceCategories.Property(category => category.Name).HasMaxLength(100);
        ConfigureStringList(serviceCategories.Property(category => category.Subcategories));

        var proposals = modelBuilder.Entity<ServiceCategoryProposal>();
        proposals.HasKey(proposal => proposal.Id);
        proposals.Property(proposal => proposal.Id).HasMaxLength(32);
        proposals.Property(proposal => proposal.Type).HasMaxLength(20);
        proposals.Property(proposal => proposal.Name).HasMaxLength(100);
        proposals.Property(proposal => proposal.ParentCategory).HasMaxLength(100);
        proposals.Property(proposal => proposal.SubmittedByUserId).HasMaxLength(32);
        proposals.Property(proposal => proposal.Status).HasMaxLength(20);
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
