namespace ShowTape.Ledger.Entries;

/// <summary>An entry whose debits and credits differ, which must never reach the ledger.</summary>
/// <param name="message">What does not add up.</param>
public sealed class UnbalancedEntryException(string message) : Exception(message);
