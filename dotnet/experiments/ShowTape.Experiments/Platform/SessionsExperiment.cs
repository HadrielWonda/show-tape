using ShowTape.Experiments.Harness;
using ShowTape.Experiments.Support;

namespace ShowTape.Experiments.Platform;

/// <summary>P1-sessions: the claims of the TypeScript experiment, through the C# SDK.</summary>
internal static class SessionsExperiment
{
    /// <summary>The session type the TypeScript experiment registers.</summary>
    public const string Tag = "showtape_customer";

    /// <summary>Runs the checks.</summary>
    public static async Task RunAsync(Laboratory lab, Experiment experiment)
    {
        var sessions = lab.Client.Sessions;

        Task<Dictionary<string, object?>> Start(string customer) => sessions.CreateAsync(lab.Target(
            ("tag", Tag),
            ("data", new Dictionary<string, object?> { ["customerId"] = customer, ["email"] = "a@example.com" })));

        async Task<bool> IsValid(string token, string env = Laboratory.Env)
        {
            try
            {
                var result = await sessions.VerifyAsync(lab.Target(("tag", Tag), ("token", token), ("env", env)));
                return Json.Text(result, "valid") == "true" || Json.Text(result, "valid") == "True";
            }
            catch (Exception)
            {
                return false;
            }
        }

        await experiment.CheckAsync("start issues a token, a refresh token and a session id", "sessions.start", async () =>
        {
            var session = await Start(Laboratory.Unique("cus"));
            Claim.Holds(Json.Text(session, "token") != "" && Json.Text(session, "refreshToken") != "" && Json.Text(session, "sessionId") != "", $"fields: {string.Join(", ", session.Keys)}");
            return "all three present";
        });
        await experiment.CheckAsync("verify accepts the token and returns the session data", "sessions.verify", async () =>
        {
            var customer = Laboratory.Unique("cus");
            var session = await Start(customer);
            var verified = await sessions.VerifyAsync(lab.Target(("tag", Tag), ("token", Json.Text(session, "token"))));
            Claim.Holds(Json.Text(verified, "data", "customerId") == customer, Json.Of(verified));
            return "valid, with the customerId it was started with";
        });
        await experiment.CheckAsync("verify rejects a tampered token", "sessions.verify", async () =>
        {
            var token = Json.Text(await Start(Laboratory.Unique("cus")), "token");
            var middle = token.Length / 2;
            var tampered = token[..middle] + (token[middle] == 'A' ? 'B' : 'A') + token[(middle + 1)..];
            Claim.Holds(!await IsValid(tampered), "a token with one character changed was accepted");
            return "refused";
        });
        await experiment.CheckAsync("a dev token is not valid in stg", "sessions.verify", async () =>
        {
            var token = Json.Text(await Start(Laboratory.Unique("cus")), "token");
            Claim.Holds(await IsValid(token), "the token is not even valid in dev");
            Claim.Holds(!await IsValid(token, "stg"), "the dev token verified in stg");
            return "valid in dev, refused in stg";
        });
        await experiment.CheckAsync("listActive shows the running session", "sessions.listActive", async () =>
        {
            var customer = Laboratory.Unique("cus");
            await Start(customer);
            var clock = System.Diagnostics.Stopwatch.StartNew();
            var count = 0;
            while (count != 1 && clock.Elapsed < TimeSpan.FromSeconds(12))
            {
                var listed = await sessions.ListActiveAsync(lab.Target(("tag", Tag), ("identifier", customer)));
                count = Json.At(listed, "sessions") is { ValueKind: System.Text.Json.JsonValueKind.Array } found ? found.GetArrayLength() : -1;
                await Task.Delay(500);
            }

            Claim.Holds(count == 1, $"{count} sessions for this customer after {clock.Elapsed.TotalSeconds:F0} s");
            return $"1 session, listed within {clock.Elapsed.TotalSeconds:F1} s";
        });
        await experiment.CheckAsync("refresh issues a working new token", "sessions.refresh sessions.verify", async () =>
        {
            var session = await Start(Laboratory.Unique("cus"));
            var renewed = await sessions.RefreshAsync(lab.Target(("tag", Tag), ("refreshToken", Json.Text(session, "refreshToken"))));
            Claim.Holds(await IsValid(Json.Text(renewed, "token")), $"the new token does not verify; fields {string.Join(", ", renewed.Keys)}");
            return "new token valid";
        });
        await experiment.CheckAsync("revoke by session id ends that session", "sessions.revoke sessions.verify", async () =>
        {
            var session = await Start(Laboratory.Unique("cus"));
            await sessions.RevokeAsync(lab.Target(("tag", Tag), ("sessionId", Json.Text(session, "sessionId"))));
            Claim.Holds(!await IsValid(Json.Text(session, "token")), "the revoked token still verifies");
            return "refused after revoke";
        });
        await experiment.CheckAsync("revoke by identifier ends every session of that customer", "sessions.revoke", async () =>
        {
            var customer = Laboratory.Unique("cus");
            var tokens = new[] { Json.Text(await Start(customer), "token"), Json.Text(await Start(customer), "token") };
            await sessions.RevokeAsync(lab.Target(("tag", Tag), ("identifier", customer)));
            var valid = new[] { await IsValid(tokens[0]), await IsValid(tokens[1]) };
            Claim.Holds(!valid.Contains(true), $"still valid after revoke: {Json.Of(valid)}");
            return "both tokens refused";
        }, security: true);
        await experiment.CheckAsync("start refuses data without the selector field", "sessions.start", () =>
            Claim.RefusedAsync(
                () => sessions.CreateAsync(lab.Target(("tag", Tag), ("data", new Dictionary<string, object?> { ["email"] = "a@example.com" }))),
                "start without customerId"));
    }
}
