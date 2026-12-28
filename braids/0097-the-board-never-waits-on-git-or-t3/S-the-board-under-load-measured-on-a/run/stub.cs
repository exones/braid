// The stub `gh` and `t3` of the load run, one exe: named `gh.exe` it answers as gh, and `stub.exe t3 ...` (from t3.cmd) as t3. Every
// answer is a made-up file under %BRAID_STUB_DIR%\<name of the current folder>, after a fixed delay; nothing is asked of any network.
// Each call is logged to %BRAID_STUB_LOG% when set; a call it doesn't know is logged as UNKNOWN and fails.
using System;
using System.Collections.Generic;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;

static class Stub
{
    const int GhMs = 1500, T3ListMs = 2000, T3ShowMs = 500, T3OtherMs = 500;
    static string dir;

    static void Log(string line)
    {
        var file = Environment.GetEnvironmentVariable("BRAID_STUB_LOG");
        if (file == null) return;
        for (var i = 0; i < 50; i++)
        {
            try { File.AppendAllText(file, DateTime.UtcNow.ToString("o") + " " + line + "\n"); return; }
            catch (IOException) { Thread.Sleep(5); }
        }
    }

    static string Read(string path)
    {
        var file = Path.Combine(dir, path);
        return File.Exists(file) ? File.ReadAllText(file) : null;
    }

    static int Say(string text)
    {
        Console.Out.Write(text);
        return 0;
    }

    static int Fail(string text)
    {
        Console.Error.WriteLine(text);
        return 1;
    }

    static string After(string[] a, string flag)
    {
        var i = Array.IndexOf(a, flag);
        return i >= 0 && i + 1 < a.Length ? a[i + 1] : null;
    }

    static int Main(string[] args)
    {
        Console.OutputEncoding = new UTF8Encoding(false);
        var t3 = args.Length > 0 && args[0] == "t3";
        var a = new List<string>(args);
        if (t3) a.RemoveAt(0);
        var words = a.ToArray();
        dir = Path.Combine(Environment.GetEnvironmentVariable("BRAID_STUB_DIR") ?? ".", new DirectoryInfo(Environment.CurrentDirectory).Name);
        var line = (t3 ? "t3 " : "gh ") + string.Join(" ", words);
        Log(line.Length > 200 ? line.Substring(0, 200) : line);
        var answer = t3 ? T3(words) : Gh(words);
        if (answer >= 0) return answer;
        Log("UNKNOWN " + (line.Length > 200 ? line.Substring(0, 200) : line));
        return Fail("stub: unknown call");
    }

    static int T3(string[] a)
    {
        if (a.Length >= 2 && a[0] == "thread" && a[1] == "list")
        {
            Thread.Sleep(T3ListMs);
            return Say(Read(@"t3\list.json") ?? "[]");
        }
        if (a.Length >= 3 && a[0] == "thread" && a[1] == "show")
        {
            Thread.Sleep(T3ShowMs);
            var shown = Read(@"t3\show\" + a[2].Replace(':', '_') + ".json");
            return shown != null ? Say(shown) : Fail("Thread " + a[2] + " is no longer available");
        }
        if (a.Length >= 2 && a[0] == "thread" && a[1] == "send")
        {
            Thread.Sleep(T3OtherMs);
            return Say("{}");
        }
        return -1;
    }

    static int Gh(string[] a)
    {
        if (a.Length < 2) return -1;
        Thread.Sleep(GhMs);
        if (a[0] == "pr" && a[1] == "list")
        {
            var head = After(a, "--head");
            if (head != null) return Say(Read(@"gh\head\" + head.Replace('/', '_') + ".json") ?? "[]");
            var state = After(a, "--state") ?? "open";
            return Say(Read(@"gh\list-" + state + ".json") ?? "[]");
        }
        if (a[0] == "pr" && a[1] == "view" && a.Length > 2)
        {
            var one = Read(@"gh\view\" + a[2] + ".json");
            return one != null ? Say(one) : Fail("GraphQL: Could not resolve to a PullRequest");
        }
        if (a[0] == "api" && a[1] == "graphql")
        {
            // The board's batch of merged-PR lookups: one alias per PR number or head branch.
            var query = string.Join(" ", a);
            var parts = new List<string>();
            foreach (Match m in Regex.Matches(query, "(a\\d+):pullRequest\\(number:(\\d+)\\)"))
            {
                parts.Add("\"" + m.Groups[1].Value + "\":" + (Read(@"gh\view\" + m.Groups[2].Value + ".json") ?? "null"));
            }
            foreach (Match m in Regex.Matches(query, "(a\\d+):pullRequests\\(headRefName:\"([^\"]+)\""))
            {
                parts.Add("\"" + m.Groups[1].Value + "\":{\"nodes\":" + (Read(@"gh\head\" + m.Groups[2].Value.Replace('/', '_') + ".json") ?? "[]") + "}");
            }
            return Say("{\"data\":{\"repository\":{" + string.Join(",", parts) + "}}}");
        }
        if (a[0] == "api" && a[1] == "rate_limit") return Say("{}");
        return -1;
    }
}
