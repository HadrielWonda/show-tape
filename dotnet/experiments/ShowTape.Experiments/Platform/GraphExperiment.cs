using ShowTape.Experiments.Harness;
using ShowTape.Experiments.Support;

namespace ShowTape.Experiments.Platform;

/// <summary>P4-graph: Neo4j, registered by the TypeScript experiment, used from the C# SDK.</summary>
internal static class GraphExperiment
{
    private static readonly string[] Bought = ["tape", "reel"];

    /// <summary>Runs the checks.</summary>
    public static async Task RunAsync(Laboratory lab, Experiment experiment)
    {
        var graph = lab.Client.Graph;
        var label = Laboratory.Unique("ShowTapeNet");
        var ids = new Dictionary<string, object?>();
        Dictionary<string, object?> Node(string name) => new() { ["labels"] = new List<string> { label }, ["properties"] = new Dictionary<string, object?> { ["name"] = name } };
        string Count(string query) => Json.Text(graph.Query(query, []), "records", "0", "n");

        await experiment.CheckAsync("Neo4j connects", "graphs.connect", () =>
        {
            var answer = graph.Connect(lab.Target(("graph", "showtape_neo4j"))!);
            return Task.FromResult(Json.Of(answer)[..Math.Min(120, Json.Of(answer).Length)]);
        });
        await experiment.CheckAsync("three nodes and two relationships are created, and only those", "graphs.createNode graphs.createRelationship", () =>
        {
            foreach (var name in Bought.Append("ada"))
            {
                ids[name] = Json.Text(graph.CreateNode(Node(name)!), "node", "id");
            }

            foreach (var product in Bought)
            {
                graph.CreateRelationship(new() { ["type"] = "BOUGHT", ["startNodeId"] = ids["ada"]!, ["endNodeId"] = ids[product]!, ["properties"] = new Dictionary<string, object?>() });
            }

            var made = $"{Count($"MATCH (n:{label}) RETURN count(n) AS n")} nodes, {Count($"MATCH (:{label})-[r:BOUGHT]->() RETURN count(r) AS n")} relationships";
            Claim.Holds(made == "3 nodes, 2 relationships", made);
            return Task.FromResult(made);
        });
        await experiment.CheckAsync("a transaction that throws leaves nothing behind", "graphs.executeTransaction", () =>
        {
            try
            {
                graph.ExecuteTransaction<int>(
                    transaction =>
                    {
                        var node = Node("ghost");
                        node["transaction"] = transaction;
                        graph.CreateNode(node!);
                        throw new InvalidOperationException("stop");
                    },
                    []);
            }
            catch (Exception error) when (error.Message.Contains("stop", StringComparison.Ordinal))
            {
                // The point of the check; the SDK wraps it in its own exception.
            }

            var ghosts = Count($"MATCH (n:{label} {{name: 'ghost'}}) RETURN count(n) AS n");
            Claim.Holds(ghosts == "0", $"{ghosts} ghost nodes");
            return Task.FromResult("node absent after rollback");
        });
        await experiment.CheckAsync("the test nodes can be deleted with their relationships", "graphs.query", () =>
        {
            graph.Query($"MATCH (n:{label}) DETACH DELETE n", []);
            var left = Count($"MATCH (n:{label}) RETURN count(n) AS n");
            Claim.Holds(left == "0", $"{left} left");
            return Task.FromResult("0 left");
        });
    }
}
