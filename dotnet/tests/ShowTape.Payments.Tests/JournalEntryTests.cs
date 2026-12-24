using ShowTape.Ledger.Accounts;
using ShowTape.Ledger.Amounts;
using ShowTape.Ledger.Entries;

namespace ShowTape.Payments.Tests;

public sealed class JournalEntryTests
{
    private static readonly EntryId Id = new("charge:order_1");

    private static Money Kobo(long amount) => new(amount, Currency.Naira);

    [Fact]
    public void Balanced_entry_keeps_its_postings()
    {
        var entry = new JournalEntry(Id, Posting.Debit(Account.ProviderClearing, Kobo(100)), Posting.Credit(Account.Sales, Kobo(60)), Posting.Credit(Account.Refunds, Kobo(40)));

        entry.Id.Should().Be(Id);
        entry.Postings.Should().HaveCount(3);
    }

    [Fact]
    public void Unequal_sides_are_refused()
    {
        var create = () => new JournalEntry(Id, Posting.Debit(Account.ProviderClearing, Kobo(100)), Posting.Credit(Account.Sales, Kobo(99)));

        create.Should().Throw<UnbalancedEntryException>().WithMessage("*100*99*");
    }

    [Fact]
    public void Mixed_currencies_are_refused_even_when_the_numbers_match()
    {
        var create = () => new JournalEntry(Id, Posting.Debit(Account.ProviderClearing, Kobo(100)), Posting.Credit(Account.Sales, new Money(100, new Currency("USD"))));

        create.Should().Throw<UnbalancedEntryException>();
    }

    [Fact]
    public void An_entry_without_postings_is_refused()
    {
        var create = () => new JournalEntry(Id);

        create.Should().Throw<UnbalancedEntryException>();
    }

    [Fact]
    public void Changing_the_source_list_does_not_change_the_entry()
    {
        var postings = new List<Posting> { Posting.Debit(Account.ProviderClearing, Kobo(5)), Posting.Credit(Account.Sales, Kobo(5)) };
        var entry = new JournalEntry(Id, postings);

        postings.Clear();

        entry.Postings.Should().HaveCount(2);
    }
}
