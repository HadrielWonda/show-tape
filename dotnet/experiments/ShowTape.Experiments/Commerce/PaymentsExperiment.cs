using ShowTape.Experiments.Harness;
using ShowTape.Experiments.Support;
using ShowTape.Ledger.Accounts;
using ShowTape.Ledger.Amounts;
using ShowTape.Payments;
using ShowTape.Payments.Ductape;
using ShowTape.Payments.Exceptions;

namespace ShowTape.Experiments.Commerce;

/// <summary>P2-payments: the payment service, with Paystack and Postgres reached through the C# SDK.</summary>
internal static class PaymentsExperiment
{
    private const string App = "goose_tape:showtape_paystack:goose_tape";
    private const string Charging = "actions.run databases.raw";

    private static readonly Money Price = new(100, Currency.Naira);

    /// <summary>Runs the checks.</summary>
    public static async Task RunAsync(Laboratory lab, Experiment experiment)
    {
        using var mocks = await MockProviders.StartAsync(lab.Settings.Repository);
        var target = new DuctapeTarget(lab.Product, Laboratory.Env);
        using var database = new PaymentDatabase(lab.Client.Database, target, "showtape_postgres", new PaymentTables(Laboratory.Unique("showtape_pay")));
        await database.PrepareAsync();
        var (ledger, store, gateway) = (new DuctapeLedger(database), new DuctapePaymentStore(database), new DuctapePaymentGateway(lab.Client.Api, target, App));
        var service = new PaymentService(gateway, store, ledger);

        static PaymentReference NewOrder() => new(Laboratory.Unique("order"));
        static object Fault(string kind, int times) => new { route = "POST /charge", kind, status = 503, times };
        async Task<int> ChargesAsync(PaymentReference order) => (await mocks.EffectsAsync("charge", order.Value)).Count;
        async Task<string> OnceAsync(PaymentReference order, string story)
        {
            var (charges, isRecorded) = (await ChargesAsync(order), await ledger.ContainsAsync(PaymentEntries.ChargeId(order)));
            Claim.Holds(charges == 1 && isRecorded, $"{story}: {charges} charges, recorded: {isRecorded}");
            return $"{story}: 1 charge, recorded";
        }

        await experiment.CheckAsync("a payment charges once and is recorded", Charging, async () =>
        {
            var order = NewOrder();
            await service.PayAsync(order, Price);
            await service.PayAsync(order, Price);
            return await OnceAsync(order, "paid twice in a row");
        });
        await experiment.CheckAsync("E08: ten simultaneous payments of one order charge once", Charging, async () =>
        {
            var order = NewOrder();
            var errors = await Task.WhenAll(Enumerable.Range(0, 10).Select(_ => CaptureAsync(() => service.PayAsync(order, Price))));
            var refused = errors.Count(error => error is PaymentInProgressException);
            Claim.Holds(errors.All(error => error is null or PaymentInProgressException), string.Join("; ", errors.Select(error => error?.GetType().Name ?? "ok")));
            return await OnceAsync(order, $"10 calls, {refused} told it was in progress");
        });
        await experiment.CheckAsync("a provider outage records nothing, and resuming completes the payment", Charging, async () =>
        {
            var order = NewOrder();
            await mocks.InjectAsync(Fault("status", 1));
            var error = await CaptureAsync(() => service.PayAsync(order, Price));
            Claim.Holds(error is GatewayUnavailableException && await ChargesAsync(order) == 0, $"{error?.GetType().Name ?? "no error"}, {await ChargesAsync(order)} charges");
            await service.ResumeAsync(order, TimeSpan.Zero);
            return await OnceAsync(order, "503, then resumed");
        });
        await experiment.CheckAsync("a connection dropped after the charge does not lose or repeat it", Charging, async () =>
        {
            var order = NewOrder();
            await mocks.InjectAsync(Fault("drop-after-commit", 1));
            await service.PayAsync(order, Price);
            return await OnceAsync(order, "answer lost, verified instead");
        });
        await experiment.CheckAsync("E05: a crash between the charge and the ledger is repaired without a second charge", Charging, async () =>
        {
            var order = NewOrder();
            var error = await CaptureAsync(() => new PaymentService(gateway, store, new CrashingLedger(ledger)).PayAsync(order, Price));
            Claim.Holds(error is IOException && await ChargesAsync(order) == 1, $"{error?.GetType().Name ?? "no error"}, {await ChargesAsync(order)} charges before resuming");
            await service.ResumeAsync(order, TimeSpan.Zero);
            return await OnceAsync(order, "crashed, then resumed");
        });
        await experiment.CheckAsync("five simultaneous refunds of 40 from a payment of 100 give back 80", Charging, async () =>
        {
            var order = NewOrder();
            await service.PayAsync(order, Price);
            var errors = await Task.WhenAll(Enumerable.Range(0, 5).Select(index => CaptureAsync(() => service.RefundAsync(new Refund($"r{index}", order, new Money(40, Currency.Naira))))));
            var refunded = (await mocks.EffectsAsync("refund", order.Value)).Sum();
            Claim.Holds(refunded == 80 && errors.Count(error => error is RefundRefusedException) == 3, $"refunded {refunded}; {string.Join("; ", errors.Select(error => error?.GetType().Name ?? "ok"))}");
            return "2 accepted, 3 refused, 80 refunded";
        });
        await experiment.CheckAsync("one refund id sent five times at once refunds once", Charging, async () =>
        {
            var order = NewOrder();
            await service.PayAsync(order, Price);
            var errors = await Task.WhenAll(Enumerable.Range(0, 5).Select(_ => CaptureAsync(() => service.RefundAsync(new Refund("same", order, new Money(10, Currency.Naira))))));
            var refunds = await mocks.EffectsAsync("refund", order.Value);
            Claim.Holds(refunds.Count == 1 && errors.All(error => error is null or RefundRefusedException), $"{refunds.Count} refunds; {string.Join("; ", errors.Select(error => error?.GetType().Name ?? "ok"))}");
            return "1 refund";
        });
        await experiment.CheckAsync("the books balance and agree with what the provider really did", "databases.raw", async () =>
        {
            var expected = (await mocks.EffectsAsync("charge")).Sum() - (await mocks.EffectsAsync("refund")).Sum();
            var owed = await ledger.BalanceAsync(Account.ProviderClearing, Currency.Naira);
            var others = await ledger.BalanceAsync(Account.Sales, Currency.Naira) + await ledger.BalanceAsync(Account.Refunds, Currency.Naira);
            Claim.Holds(owed == expected && owed + others == 0, $"clearing {owed}, provider {expected}, other accounts {others}");
            return $"clearing {owed} equals charges minus refunds at the provider; all accounts sum to 0";
        });
        await database.DropAsync();
    }

    private static async Task<Exception?> CaptureAsync(Func<Task> operation)
    {
        try
        {
            await operation();
            return null;
        }
        catch (Exception error)
        {
            return error;
        }
    }
}
