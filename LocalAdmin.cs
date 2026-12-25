using System.Runtime.Versioning;
using System.Security.Cryptography;
using System.Text.Json;

// Development only. No credentials in the repository, process arguments, or startup logs.
[SupportedOSPlatform("windows")]
internal sealed record LocalAdmin(string? Password)
{
    static string DirectoryPath => Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "StroiHub");
    static string FilePath => Path.Combine(DirectoryPath, "local-admin.dpapi");

    public static LocalAdmin Open(bool create)
    {
        if (File.Exists(FilePath))
        {
            var bytes = ProtectedData.Unprotect(File.ReadAllBytes(FilePath), null, DataProtectionScope.CurrentUser);
            return JsonSerializer.Deserialize<LocalAdmin>(bytes) ?? throw new InvalidDataException();
        }
        if (!create) throw new InvalidOperationException("Local administrator is not initialized.");
        Directory.CreateDirectory(DirectoryPath);
        var account = new LocalAdmin(Convert.ToBase64String(RandomNumberGenerator.GetBytes(24)) + "aZ7");
        using var output = new FileStream(FilePath, FileMode.CreateNew, FileAccess.Write);
        output.Write(account.ProtectedBytes());
        return account;
    }

    byte[] ProtectedBytes() => ProtectedData.Protect(
        JsonSerializer.SerializeToUtf8Bytes(this), null, DataProtectionScope.CurrentUser);

    public static void FinishSetup()
    {
        if (!File.Exists(FilePath)) return;
        LocalAdmin account;
        try
        {
            account = Open(false);
        }
        catch (CryptographicException)
        {
            // The database password has already been verified. A different Windows
            // identity cannot read the setup file. Leave it for the owner to retire.
            Console.Error.WriteLine("Local admin setup cleanup deferred. Sign in under the Windows account that created the setup file.");
            return;
        }
        if (account.Password is null) return;
        var temp = Path.Combine(DirectoryPath, Path.GetRandomFileName());
        File.WriteAllBytes(temp, (account with { Password = null }).ProtectedBytes());
        File.Move(temp, FilePath, overwrite: true);
    }

    public static void ShowSetup()
    {
        if (Console.IsOutputRedirected || Console.IsInputRedirected)
            throw new InvalidOperationException("Use an interactive Windows terminal.");
        var account = File.Exists(FilePath) ? Open(false) : null;
        if (account?.Password is null)
        {
            Console.WriteLine("Входът вече е настроен. Използвай запазената парола.");
            return;
        }
        Console.WriteLine("Пази данните в тайна. Запази паролата в мениджър на пароли преди първия вход.");
        Console.WriteLine("Имейл: admin@stroihub.bg");
        Console.WriteLine("Парола: " + account.Password);
        Console.WriteLine("След първия вход тези данни повече няма да се показват. Натисни клавиш за изчистване.");
        Console.ReadKey(true);
        Console.Clear();
    }
}
