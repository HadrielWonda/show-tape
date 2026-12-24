using ShowTape.Ledger.Amounts;
using ShowTape.Payments.Interfaces;

namespace ShowTape.Payments.Ductape;

/// <summary>Claims in Postgres, through Ductape. Each method is one statement, which makes it atomic.</summary>
/// <param name="database">The payment tables.</param>
public sealed class DuctapePaymentStore(PaymentDatabase database) : IPaymentStore
{
    private string Claims => database.Tables.Claims;

    private string Refunds => database.Tables.Refunds;

    /// <inheritdoc />
    public Task<bool> TryClaimAsync(PaymentReference reference, Money amount, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(reference);
        ArgumentNullException.ThrowIfNull(amount);
        return ChangedAsync(
            $"INSERT INTO {Claims} (reference, amount, currency) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING RETURNING reference",
            [reference.Value, amount.MinorUnits, amount.Currency.Code],
            cancellationToken);
    }

    /// <inheritdoc />
    public async Task<Money?> TryTakeOverAsync(PaymentReference reference, TimeSpan idleFor, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(reference);
        var rows = await database.QueryAsync(
            $"UPDATE {Claims} SET touched_at = now() WHERE reference = $1 AND touched_at <= now() - $2 * interval '1 second' RETURNING amount, currency",
            [reference.Value, idleFor.TotalSeconds],
            cancellationToken).ConfigureAwait(false);
        return rows.Count == 0 ? null : new Money(rows[0].GetProperty("amount").GetInt64(), new Currency(rows[0].GetProperty("currency").GetString() ?? string.Empty));
    }

    /// <inheritdoc />
    public Task ReleaseAsync(PaymentReference reference, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(reference);
        return ChangedAsync($"DELETE FROM {Claims} WHERE reference = $1 RETURNING reference", [reference.Value], cancellationToken);
    }

    /// <inheritdoc />
    /// <remarks>
    /// The update locks the payment's row, so refunds of one payment queue up. A repeated id breaks the
    /// refunds' primary key, which undoes the whole statement, including the amount set aside.
    /// </remarks>
    public async Task<bool> TryReserveRefundAsync(Refund refund, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(refund);
        try
        {
            return await ChangedAsync(
                $"WITH reserved AS (UPDATE {Claims} SET refunded = refunded + $3 WHERE reference = $1 AND currency = $4 AND refunded + $3 <= amount RETURNING reference) INSERT INTO {Refunds} (reference, refund_id, amount) SELECT reference, $2, $3 FROM reserved RETURNING refund_id",
                [refund.Payment.Value, refund.Id, refund.Amount.MinorUnits, refund.Amount.Currency.Code],
                cancellationToken).ConfigureAwait(false);
        }
        catch (Exception error) when (error is not OperationCanceledException)
        {
            if (await IsReservedAsync(refund, cancellationToken).ConfigureAwait(false))
            {
                return false;
            }

            throw;
        }
    }

    /// <inheritdoc />
    public Task ReleaseRefundAsync(Refund refund, CancellationToken cancellationToken = default)
    {
        ArgumentNullException.ThrowIfNull(refund);
        return ChangedAsync(
            $"WITH released AS (DELETE FROM {Refunds} WHERE reference = $1 AND refund_id = $2 RETURNING reference, amount) UPDATE {Claims} AS claim SET refunded = claim.refunded - released.amount FROM released WHERE claim.reference = released.reference RETURNING claim.reference",
            [refund.Payment.Value, refund.Id],
            cancellationToken);
    }

    private Task<bool> IsReservedAsync(Refund refund, CancellationToken cancellationToken) =>
        ChangedAsync($"SELECT refund_id FROM {Refunds} WHERE reference = $1 AND refund_id = $2", [refund.Payment.Value, refund.Id], cancellationToken);

    private async Task<bool> ChangedAsync(string sql, IReadOnlyList<object?> values, CancellationToken cancellationToken)
    {
        var rows = await database.QueryAsync(sql, values, cancellationToken).ConfigureAwait(false);
        return rows.Count > 0;
    }
}
