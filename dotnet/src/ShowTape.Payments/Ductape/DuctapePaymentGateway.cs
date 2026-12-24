using System.Globalization;
using System.Text.Json;
using Ductape.Sdk.Actions;
using ShowTape.Ledger.Amounts;
using ShowTape.Payments.Exceptions;
using ShowTape.Payments.Interfaces;

namespace ShowTape.Payments.Ductape;

/// <summary>Paystack as a Ductape app, with the actions <c>charge</c>, <c>verify</c> and <c>refund</c>.</summary>
/// <param name="actions">The SDK's action runner (<c>client.Api</c>).</param>
/// <param name="target">The product and environment.</param>
/// <param name="app">The app's access tag.</param>
public sealed class DuctapePaymentGateway(ActionsService actions, DuctapeTarget target, string app) : IPaymentGateway
{
    private const int RequestTimeout = 408;
    private const int TooManyRequests = 429;
    private const int FirstServerError = 500;

    /// <inheritdoc />
    public async Task ChargeAsync(PaymentReference reference, Money amount, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(reference);
        ArgumentNullException.ThrowIfNull(amount);
        await RunAsync("charge", "body", new() { ["reference"] = reference.Value, ["amount"] = amount.MinorUnits }, cancellationToken).ConfigureAwait(false);
    }

    /// <inheritdoc />
    public async Task<Money?> FindChargeAsync(PaymentReference reference, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(reference);
        var answer = await RunAsync("verify", "params", new() { ["reference"] = reference.Value }, cancellationToken).ConfigureAwait(false);
        var charge = answer.GetProperty("data").GetProperty("data");
        return charge.GetProperty("status").GetString() == "success"
            ? new Money(charge.GetProperty("amount").GetInt64(), new Currency(charge.GetProperty("currency").GetString() ?? string.Empty))
            : null;
    }

    /// <inheritdoc />
    public async Task RefundAsync(Refund refund, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(refund);
        await RunAsync("refund", "body", new() { ["transaction"] = refund.Payment.Value, ["amount"] = refund.Amount.MinorUnits }, cancellationToken).ConfigureAwait(false);
    }

    /// <summary>
    /// The SDK reports a dropped connection as code 500, the same as a real 500, so every server
    /// error counts as "outcome unknown".
    /// </summary>
    internal static bool IsOutcomeUnknown(string? code) =>
        !int.TryParse(code, NumberStyles.None, CultureInfo.InvariantCulture, out var status)
        || status is RequestTimeout or TooManyRequests or >= FirstServerError;

    private async Task<JsonElement> RunAsync(string action, string section, Dictionary<string, object?> values, CancellationToken cancellationToken)
    {
        var input = new Dictionary<string, object?> { [section] = values };
        try
        {
            var answer = await actions.RunAsync(target.With(("app", app), ("action", action), ("input", input)), cancellationToken).ConfigureAwait(false);
            return JsonSerializer.SerializeToElement(answer);
        }
        catch (ActionExecutionException error) when (IsOutcomeUnknown(error.Code))
        {
            throw new GatewayUnavailableException($"The provider did not complete '{action}'.", error);
        }
        catch (ActionExecutionException error)
        {
            throw new PaymentDeclinedException($"The provider refused '{action}'.", error);
        }
    }
}
