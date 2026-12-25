using System.Text.Json;

record PlanOffer(string Code, string Name, int Cents, int Days, string? Role = null, int Limit = 0, int BoostDays = 0);
record PlanOrder(string Code, int Cents, DateTimeOffset Start, DateTimeOffset End, DateTimeOffset BoostEnd,
    DateTimeOffset? CancelledAt = null);
record PlanChoice(string Code, int Revision);

static class Plans
{
    public static readonly PlanOffer[] Offers = [
        new("pro", "PRO", 799, 30, "professional", 100, 3),
        new("business", "BUSINESS", 1999, 30, "company", 300, 7),
        new("day", "24 часа", 199, 1),
        new("week", "7 дни", 599, 7),
        new("month", "30 дни", 1499, 30)
    ];

    static PlanOrder[] Orders(User u) => JsonSerializer.Deserialize<PlanOrder[]>(u.DemoOrders ?? "[]") ?? [];
    static int Revision(PlanOrder[] orders) => orders.Length + orders.Count(o => o.CancelledAt != null);

    public static (PlanOffer? Plan, DateTimeOffset? End, DateTimeOffset? BoostEnd, int Limit) State(User u)
    {
        var orders = Orders(u).Where(o => o.CancelledAt == null).ToArray();
        var now = DateTimeOffset.UtcNow;
        var active = orders.LastOrDefault(o => o.End > now && Offers.Any(p => p.Code == o.Code && p.Role == u.Role));
        var plan = Offers.FirstOrDefault(p => p.Code == active?.Code);
        return (plan, active?.End, orders.LastOrDefault(o => o.BoostEnd > now)?.BoostEnd,
            plan?.Limit ?? (u.Role == "company" ? 10 : 5));
    }

    public static object Account(User u, AppData data)
    {
        var state = State(u);
        var orders = Orders(u);
        var now = DateTimeOffset.UtcNow;
        var month = new DateTimeOffset(now.Year, now.Month, 1, 0, 0, 0, TimeSpan.Zero);
        var requests = data.Projects.Where(p => p.ProfessionalId == u.Id).ToArray();
        return new {
            u.Role, u.Name, plan = state.Plan?.Name ?? "Free", state.End, state.BoostEnd, state.Limit,
            revision = Revision(orders), temporary = data is SampleData,
            projects = data.PortfolioProjects.Count(p => p.UserId == u.Id),
            history = orders.Reverse().Take(10),
            stats = state.Plan == null ? null : new {
                favorites = data.Favorites.Count(f => f.ProfessionalId == u.Id),
                months = Enumerable.Range(-5, 6).Select(i => new {
                    start = month.AddMonths(i),
                    count = requests.Count(p => p.CreatedAt >= month.AddMonths(i) && p.CreatedAt < month.AddMonths(i+1))
                }).ToArray()
            }
        };
    }

    public static IResult Change(User u, PlanChoice choice, AppData data, Action save)
    {
        var orders = Orders(u);
        var state = State(u);
        if (Revision(orders) != choice.Revision)
            return Results.Conflict(new { message = "Абонаментът е променен. Обнови страницата." });
        if (choice.Code == "cancel")
        {
            if (state.Plan == null)
                return Results.Conflict(new { message = "Нямаш активен абонамент. Обнови страницата." });
            var index = Array.FindLastIndex(orders, o => o.Code == state.Plan.Code && o.CancelledAt == null);
            orders[index] = orders[index] with { CancelledAt = DateTimeOffset.UtcNow };
            return Commit(u, orders, data, save);
        }
        var offer = Offers.FirstOrDefault(p => p.Code == choice.Code);
        if (offer == null || (offer.Role != null && offer.Role != u.Role))
            return Results.BadRequest(new { message = "Избери подходящ план за профила си." });
        if (offer.Role != null ? state.Plan != null : state.BoostEnd != null)
            return Results.Conflict(new { message = "Планът или промотирането вече е активно. Обнови страницата." });
        if (offer.Role == null && !data.Listings.Any(l => l.UserId == u.Id))
            return Results.BadRequest(new { message = "Добави услуга преди да промотираш профила." });
        var now = DateTimeOffset.UtcNow;
        var boostEnd = (state.BoostEnd ?? now).AddDays(offer.Role == null ? offer.Days : offer.BoostDays);
        var order = new PlanOrder(offer.Code, offer.Cents, now, now.AddDays(offer.Days), boostEnd);
        return Commit(u, orders.Append(order), data, save);
    }

    static IResult Commit(User u, IEnumerable<PlanOrder> orders, AppData data, Action save)
    {
        var previous = u.DemoOrders;
        u.DemoOrders = JsonSerializer.Serialize(orders);
        try { save(); }
        catch { u.DemoOrders = previous; throw; }
        return Results.Ok(Account(u, data));
    }

    public static object Report(AppData data)
    {
        var providers = data.Users.Where(u => u.Role is "professional" or "company").ToArray();
        var orders = providers.SelectMany(Orders).ToArray();
        return new {
            active = providers.Count(u => State(u).Plan != null),
            promoted = providers.Count(u => State(u).BoostEnd != null),
            total = orders.Sum(o => (long)o.Cents),
            items = Offers.Select(p => new {
                p.Name, promotion = p.Role == null, count = orders.Count(o => o.Code == p.Code),
                cents = orders.Where(o => o.Code == p.Code).Sum(o => (long)o.Cents)
            }).ToArray()
        };
    }
}
