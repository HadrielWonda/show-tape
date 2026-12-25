namespace ShowTape.Experiments.Support;

/// <summary>The mocks' ports; they start in this order, so the last one answering means all do.</summary>
internal enum ProviderPort
{
    /// <summary>Mock Paystack.</summary>
    Paystack = 4101,

    /// <summary>The first mock email provider; its ledger also holds mail sent over SMTP.</summary>
    EmailPrimary = 4103,

    /// <summary>The second mock SMS provider.</summary>
    SmsBackup = 4106,
}
