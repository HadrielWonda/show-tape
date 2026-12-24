using ShowTape.Ledger.Accounts;
using ShowTape.Ledger.Amounts;
using ShowTape.Ledger.Entries;
using ShowTape.Payments.Ductape;

namespace ShowTape.Payments.Tests;

public sealed class ValueObjectTests
{
    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    public void Money_must_be_positive(long minorUnits)
    {
        var create = () => new Money(minorUnits, Currency.Naira);

        create.Should().Throw<ArgumentOutOfRangeException>();
    }

    [Fact]
    public void Equal_amounts_in_different_currencies_differ()
    {
        new Money(100, Currency.Naira).Should().Be(new Money(100, new Currency("NGN")));
        new Money(100, Currency.Naira).Should().NotBe(new Money(100, new Currency("USD")));
    }

    [Theory]
    [InlineData("")]
    [InlineData("ngn")]
    [InlineData("NG")]
    [InlineData("NGNN")]
    [InlineData("N1N")]
    public void Currency_needs_three_capitals(string code)
    {
        var create = () => new Currency(code);

        create.Should().Throw<ArgumentException>();
    }

    [Theory]
    [InlineData("")]
    [InlineData("order 1")]
    [InlineData("order:1")]
    [InlineData("order/1")]
    public void Reference_refuses_what_the_provider_refuses(string value)
    {
        var create = () => new PaymentReference(value);

        create.Should().Throw<ArgumentException>();
    }

    [Theory]
    [InlineData("payments; DROP TABLE users")]
    [InlineData("Payments")]
    [InlineData("")]
    public void Table_prefix_refuses_anything_but_an_identifier(string prefix)
    {
        var create = () => new PaymentTables(prefix);

        create.Should().Throw<ArgumentException>();
    }

    [Fact]
    public void Blank_entry_ids_are_refused()
    {
        var create = () => new EntryId(" ");

        create.Should().Throw<ArgumentException>();
    }

    [Fact]
    public void Values_read_well_in_messages()
    {
        new Money(100, Currency.Naira).ToString().Should().Be("100 NGN (minor units)");
        Account.Sales.ToString().Should().Be("sales");
        new PaymentTables("shop").Journal.Should().Be("shop_journal");
    }

    [Theory]
    [InlineData("500", true)]
    [InlineData("503", true)]
    [InlineData("429", true)]
    [InlineData("408", true)]
    [InlineData(null, true)]
    [InlineData("ECONNRESET", true)]
    [InlineData("400", false)]
    [InlineData("404", false)]
    public void Only_a_clear_refusal_counts_as_one(string? code, bool isUnknown)
    {
        DuctapePaymentGateway.IsOutcomeUnknown(code).Should().Be(isUnknown);
    }
}
