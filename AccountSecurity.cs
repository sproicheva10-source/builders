using System.Net;
using System.Security.Cryptography;
using System.Threading.RateLimiting;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Caching.Memory;

internal sealed class LoginAttempts(TimeProvider clock)
{
    sealed record Failures(int Count, DateTimeOffset RetryAt);
    readonly MemoryCache cache = new(new MemoryCacheOptions { SizeLimit = 20000 });
    public int Remaining(string email)
    {
        var state = cache.Get<Failures>(email);
        if (state is null) return 0;
        return Math.Max(0, (int)Math.Ceiling((state.RetryAt - clock.GetUtcNow()).TotalSeconds));
    }
    public bool Suspicious(string email) => cache.Get<Failures>(email)?.Count >= 3;
    public int Fail(string email)
    {
        lock (cache)
        {
            var count = (cache.Get<Failures>(email)?.Count ?? 0) + 1;
            var seconds = count switch { < 5 => 0, 5 => 5, 6 => 10, 7 => 20, _ => 30 };
            cache.Set(email, new Failures(count, clock.GetUtcNow().AddSeconds(seconds)), new MemoryCacheEntryOptions
            {
                Size = 1, AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(5)
            });
            return seconds;
        }
    }
    public void Clear(string email) => cache.Remove(email);
}

internal sealed class LoginChallenge(IConfiguration config, IHttpClientFactory clients)
{
    readonly string? secret = config["STROIHUB_TURNSTILE_SECRET"];
    public string? SiteKey { get; } = config["STROIHUB_TURNSTILE_SITE_KEY"];
    public bool Enabled => !string.IsNullOrWhiteSpace(SiteKey) && !string.IsNullOrWhiteSpace(secret);
    public IResult Required() => Results.Json(new
    {
        siteKey = SiteKey, message = "Направи проверката за сигурност и опитай отново."
    }, statusCode: 403);

    public async Task<bool> VerifyAsync(string? token, CancellationToken cancellation)
    {
        if (token is not { Length: > 0 and <= 2048 }) return false;
        using var client = clients.CreateClient();
        client.Timeout = TimeSpan.FromSeconds(8);
        using var form = new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["secret"] = secret!, ["response"] = token
        });
        try
        {
            using var response = await client.PostAsync(
                "https://challenges.cloudflare.com/turnstile/v0/siteverify", form, cancellation);
            return response.IsSuccessStatusCode &&
                await response.Content.ReadFromJsonAsync<ChallengeResult>(cancellation) is { Success: true, Action: "login" };
        }
        catch (Exception ex) when (ex is HttpRequestException or TaskCanceledException or System.Text.Json.JsonException)
        {
            return false;
        }
    }

    sealed record ChallengeResult(bool Success, string? Action);
}

internal sealed record LoginSession(string UserId, DateTimeOffset Until, TimeSpan Idle, DateTimeOffset LastSeen, SampleData? Sample);

internal sealed class SessionStore
{
    readonly Dictionary<string, LoginSession> sessions = new();
    readonly TimeProvider clock;
    public SessionStore(TimeProvider clock) => this.clock = clock;

    static bool LocalHttp(HttpRequest request) =>
        !request.IsHttps && request.HttpContext.Connection.RemoteIpAddress is { } ip &&
        IPAddress.IsLoopback(ip) && request.Host.Host is "localhost" or "127.0.0.1" or "[::1]" &&
        request.HttpContext.RequestServices.GetRequiredService<IHostEnvironment>().IsDevelopment();

    static string Name(HttpRequest request) => LocalHttp(request) ? "stroihub_local" : "__Host-stroihub";
    static CookieOptions Options(HttpRequest request) => new()
    {
        Path = "/", HttpOnly = true, Secure = !LocalHttp(request), SameSite = SameSiteMode.Lax
    };

    static bool Expired(LoginSession s, DateTimeOffset now) => now >= s.Until || now - s.LastSeen >= s.Idle;

    public void Start(HttpRequest request, User user, bool remember, SampleData? sample = null)
    {
        var now = clock.GetUtcNow();
        var admin = user.Role == "admin";
        var options = Options(request);
        var until = now.AddHours(admin ? 4 : remember ? 168 : 12);
        if (remember && !admin) options.Expires = until;
        var id = Convert.ToHexString(RandomNumberGenerator.GetBytes(32));
        lock (sessions)
        {
            foreach (var key in sessions.Where(p => Expired(p.Value, now)).Select(p => p.Key).ToList())
                sessions.Remove(key);
            if (request.Cookies[Name(request)] is { } previous) sessions.Remove(previous);
            sessions[id] = new(user.Id, until, TimeSpan.FromMinutes(admin ? 15 : 30), now, sample);
        }
        request.HttpContext.Response.Cookies.Append(Name(request), id, options);
    }

    public string? Get(HttpRequest request) => Resolve(request)?.UserId;

    public AppData DataFor(HttpRequest request, AppData live) => Resolve(request)?.Sample ?? live;

    // Bind identity and data to the same session for the entire request, including concurrent logout.
    LoginSession? Resolve(HttpRequest request)
    {
        if (request.HttpContext.Items[typeof(LoginSession)] is LoginSession current) return current;
        if (request.Cookies[Name(request)] is not { } id) return null;
        lock (sessions)
        {
            var now = clock.GetUtcNow();
            if (!sessions.TryGetValue(id, out var session)) return null;
            if (Expired(session, now))
            {
                sessions.Remove(id);
                return null;
            }
            if (request.Headers["X-Background"] != "1" && !request.Path.StartsWithSegments("/api/account/session"))
                sessions[id] = session with { LastSeen = now };
            request.HttpContext.Items[typeof(LoginSession)] = session;
            return session;
        }
    }

    public void End(HttpRequest request)
    {
        if (request.Cookies[Name(request)] is { } id)
            lock (sessions) sessions.Remove(id);
        request.HttpContext.Response.Cookies.Delete(Name(request), Options(request));
    }

    public void Revoke(string userId, AppData data)
    {
        lock (sessions)
            foreach (var key in sessions.Where(p => p.Value.UserId == userId && ReferenceEquals(p.Value.Sample, data as SampleData)).Select(p => p.Key).ToList())
                sessions.Remove(key);
    }
}

internal static class WebSecurity
{
    public static void AddLimits(IServiceCollection services)
    {
        services.AddRateLimiter(options =>
        {
            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(context =>
            {
                var path = context.Request.Path;
                if (!path.StartsWithSegments("/api")) return RateLimitPartition.GetNoLimiter("assets");
                var auth = path.StartsWithSegments("/api/auth");
                var submission = path.StartsWithSegments("/api/contact") || path.StartsWithSegments("/api/reports");
                var bucket = auth ? "auth" : submission ? "contact" : "api";
                return RateLimitPartition.GetFixedWindowLimiter(bucket + context.Connection.RemoteIpAddress,
                    _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = auth ? 30 : bucket == "contact" ? 5 : 240,
                        Window = TimeSpan.FromMinutes(1), QueueLimit = 0
                    });
            });
            options.RejectionStatusCode = 429;
            options.OnRejected = async (rejection, cancellation) =>
            {
                rejection.HttpContext.Response.Headers.RetryAfter = "60";
                await rejection.HttpContext.Response.WriteAsJsonAsync(new { message = "Твърде много заявки. Опитай след минута." }, cancellation);
            };
        });
    }

    public static void Configure(WebApplication app, SessionStore sessions)
    {
        app.Use(async (context, next) =>
        {
            var req = context.Request;
            var headers = context.Response.Headers;
            headers["X-Content-Type-Options"] = "nosniff";
            headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
            headers["Content-Security-Policy"] = "base-uri 'self'; object-src 'none'; frame-ancestors 'none'";
            if (!app.Environment.IsDevelopment()) headers["Strict-Transport-Security"] = "max-age=31536000";
            if (req.Path.StartsWithSegments("/api"))
            {
                headers.CacheControl = "no-store";
                // Browsers cannot set this custom header cross-origin without a successful CORS preflight.
                if (!HttpMethods.IsGet(req.Method) && !HttpMethods.IsHead(req.Method) &&
                    (req.Headers["X-StroiHub"] != "1" ||
                     (req.Headers.ContainsKey("Sec-Fetch-Site") && req.Headers["Sec-Fetch-Site"] != "same-origin")))
                {
                    context.Response.StatusCode = 403;
                    return;
                }
            }
            await next();
        });
        app.UseRateLimiter();
        app.Use(async (context, next) =>
        {
            var request = context.Request;
            if (request.Path.StartsWithSegments("/api/admin") ||
                request.Path.StartsWithSegments("/api/account") ||
                request.Path.StartsWithSegments("/api/projects"))
            {
                var id = sessions.Get(request);
                if (id is null || request.Headers.TryGetValue("X-Profile-Id", out var expected) && expected != id)
                {
                    context.Response.StatusCode = 401;
                    return;
                }
            }
            await next();
        });
        // Keep the project directory out of the default web root. Expose only the site's public assets.
        var provider = new PhysicalFileProvider(app.Environment.ContentRootPath);
        app.Lifetime.ApplicationStopped.Register(provider.Dispose);
        app.UseWhen(context => PublicAsset(context.Request.Path.Value),
            branch => branch.UseStaticFiles(new StaticFileOptions { FileProvider = provider }));
    }

    static bool PublicAsset(string? path)
    {
        if (path is null || path.Contains("..") || path.Contains('\\') || path.Contains(':')) return false;
        if (path.StartsWith("/images/", StringComparison.Ordinal))
            return Path.GetExtension(path).ToLowerInvariant() is ".jpg" or ".jpeg" or ".webp" or ".png" or ".svg" or ".gif" or ".avif";
        return path is "/locations.json" or "/three-license.txt" or "/logo.png" ||
            (path.LastIndexOf('/') == 0 && Path.GetExtension(path) is ".html" or ".css" or ".js");
    }
}
