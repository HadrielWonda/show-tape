using System.Diagnostics;

namespace ShowTape.Experiments.Support;

/// <summary>Waits for something that happens in the background.</summary>
internal static class Eventually
{
    private static readonly TimeSpan PollInterval = TimeSpan.FromMilliseconds(500);

    /// <summary>Repeats a read until it holds.</summary>
    /// <returns>False when it never did within the limit.</returns>
    public static async Task<bool> HoldsAsync(Func<Task<bool>> read, TimeSpan limit)
    {
        var clock = Stopwatch.StartNew();
        while (!await read().ConfigureAwait(false))
        {
            if (clock.Elapsed > limit)
            {
                return false;
            }

            await Task.Delay(PollInterval).ConfigureAwait(false);
        }

        return true;
    }
}
