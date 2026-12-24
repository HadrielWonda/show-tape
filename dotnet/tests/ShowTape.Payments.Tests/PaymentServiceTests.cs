using ShowTape.Ledger.Accounts;
using ShowTape.Ledger.Amounts;
using ShowTape.Payments.Exceptions;
using ShowTape.Payments.Tests.Fakes;

namespace ShowTape.Payments.Tests;

public sealed class PaymentServiceTests
{
    private static readonly PaymentReference Order = new("order_1");
    private static readonly Money Price = new(100, Currency.Naira);

    private readonly FakeGateway _gateway = new();
    private readonly InMemoryLedger _ledger = new();
    private readonly PaymentService _service;

    public PaymentServiceTests() => _service = new PaymentService(_gateway, new InMemoryPaymentStore(), _ledger);

    private static Refund Refund(string id, long amount, string currency = "NGN") => new(id, Order, new Money(amount, new Currency(currency)));

    private Task<long> OwedAsync() => _ledger.BalanceAsync(Account.ProviderClearing, Currency.Naira);

    [Fact]
    public async Task Paying_charges_once_and_records_it()
    {
        await _service.PayAsync(Order, Price);
        await _service.PayAsync(Order, Price);

        _gateway.Charges.Should().Be(1);
        (await OwedAsync()).Should().Be(100);
        (await _ledger.BalanceAsync(Account.Sales, Currency.Naira)).Should().Be(-100);
    }

    [Fact]
    public async Task Fifty_simultaneous_calls_charge_once()
    {
        var calls = Enumerable.Range(0, 50).Select(_ => Record.ExceptionAsync(() => _service.PayAsync(Order, Price)));

        var errors = await Task.WhenAll(calls);

        errors.OfType<Exception>().Should().AllBeOfType<PaymentInProgressException>();
        _gateway.Charges.Should().Be(1);
        _ledger.Count.Should().Be(1);
    }

    [Fact]
    public async Task Declined_payment_can_be_tried_again()
    {
        _gateway.FailBefore = new PaymentDeclinedException("insufficient funds");
        await _service.Invoking(service => service.PayAsync(Order, Price)).Should().ThrowAsync<PaymentDeclinedException>();
        _gateway.FailBefore = null;

        await _service.PayAsync(Order, Price);

        _gateway.Charges.Should().Be(1);
        _ledger.Count.Should().Be(1);
    }

    [Fact]
    public async Task Connection_lost_after_the_charge_is_still_recorded()
    {
        _gateway.FailAfter = new GatewayUnavailableException("dropped");

        await _service.PayAsync(Order, Price);

        _gateway.Charges.Should().Be(1);
        (await OwedAsync()).Should().Be(100);
    }

    [Fact]
    public async Task Provider_outage_records_nothing_and_resume_finishes()
    {
        _gateway.FailBefore = new GatewayUnavailableException("down");
        await _service.Invoking(service => service.PayAsync(Order, Price)).Should().ThrowAsync<GatewayUnavailableException>();
        _ledger.Count.Should().Be(0);
        _gateway.FailBefore = null;

        await _service.ResumeAsync(Order, TimeSpan.Zero);

        _gateway.Charges.Should().Be(1);
        (await OwedAsync()).Should().Be(100);
    }

    [Fact]
    public async Task Crash_between_charge_and_ledger_is_repaired_without_a_second_charge()
    {
        _ledger.CrashOnPost = true;
        await _service.Invoking(service => service.PayAsync(Order, Price)).Should().ThrowAsync<IOException>();
        _ledger.CrashOnPost = false;

        await _service.ResumeAsync(Order, TimeSpan.Zero);
        await _service.ResumeAsync(Order, TimeSpan.Zero);

        _gateway.Charges.Should().Be(1);
        _ledger.Count.Should().Be(1);
    }

    [Fact]
    public async Task Resume_leaves_a_fresh_claim_alone()
    {
        _ledger.CrashOnPost = true;
        await _service.Invoking(service => service.PayAsync(Order, Price)).Should().ThrowAsync<IOException>();

        await _service.Invoking(service => service.ResumeAsync(Order, TimeSpan.FromMinutes(5))).Should().ThrowAsync<PaymentInProgressException>();
    }

    [Fact]
    public async Task Resume_stops_when_the_provider_charged_another_amount()
    {
        await _gateway.ChargeAsync(Order, new Money(999, Currency.Naira));
        _gateway.FailBefore = new GatewayUnavailableException("down");

        await _service.Invoking(service => service.PayAsync(Order, Price)).Should().ThrowAsync<PaymentMismatchException>();

        _ledger.Count.Should().Be(0);
    }

    [Fact]
    public async Task Refunds_never_exceed_the_payment()
    {
        await _service.PayAsync(Order, Price);
        await _service.RefundAsync(Refund("first", 60));

        await _service.Invoking(service => service.RefundAsync(Refund("second", 41))).Should().ThrowAsync<RefundRefusedException>();
        await _service.RefundAsync(Refund("third", 40));

        _gateway.Refunds.Should().Be(2);
        (await OwedAsync()).Should().Be(0);
    }

    [Fact]
    public async Task Repeating_a_refund_does_nothing()
    {
        await _service.PayAsync(Order, Price);

        await _service.RefundAsync(Refund("first", 30));
        await _service.RefundAsync(Refund("first", 30));

        _gateway.Refunds.Should().Be(1);
        (await OwedAsync()).Should().Be(70);
    }

    [Fact]
    public async Task Refund_needs_a_recorded_payment_in_the_same_currency()
    {
        await _service.Invoking(service => service.RefundAsync(Refund("early", 10))).Should().ThrowAsync<RefundRefusedException>();
        await _service.PayAsync(Order, Price);

        await _service.Invoking(service => service.RefundAsync(Refund("dollars", 10, "USD"))).Should().ThrowAsync<RefundRefusedException>();

        _gateway.Refunds.Should().Be(0);
    }

    [Fact]
    public async Task Declined_refund_frees_its_amount()
    {
        await _service.PayAsync(Order, Price);
        _gateway.FailBefore = new PaymentDeclinedException("closed account");
        await _service.Invoking(service => service.RefundAsync(Refund("first", 100))).Should().ThrowAsync<PaymentDeclinedException>();
        _gateway.FailBefore = null;

        await _service.RefundAsync(Refund("second", 100));

        (await OwedAsync()).Should().Be(0);
    }

    [Fact]
    public async Task Refund_with_an_unknown_outcome_stays_reserved()
    {
        await _service.PayAsync(Order, Price);
        _gateway.FailAfter = new GatewayUnavailableException("dropped");
        await _service.Invoking(service => service.RefundAsync(Refund("first", 100))).Should().ThrowAsync<GatewayUnavailableException>();
        _gateway.FailAfter = null;

        await _service.Invoking(service => service.RefundAsync(Refund("second", 1))).Should().ThrowAsync<RefundRefusedException>();

        _gateway.Refunds.Should().Be(1);
    }
}
