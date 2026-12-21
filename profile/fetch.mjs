import { mkdir, readFile, writeFile } from "node:fs/promises";

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log("No GITHUB_TOKEN set, skipping fetch. render.mjs will use saved or sample data.");
  process.exit(0);
}

const { username } = JSON.parse(await readFile(new URL("./config.json", import.meta.url), "utf8"));

async function gql(query, variables) {
  const res = await fetch("https://api.github.com/graphql", {
    method: "POST",
    headers: { Authorization: `bearer ${token}`, "User-Agent": "profile-cards" },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || body.errors) {
    throw new Error(`GraphQL ${res.status}: ${JSON.stringify(body.errors ?? body)}`);
  }
  return body.data;
}

const { user } = await gql(
  `query($login: String!) {
    user(login: $login) {
      followers { totalCount }
      pullRequests { totalCount }
      issues { totalCount }
      contributionsCollection {
        contributionYears
        contributionCalendar {
          totalContributions
          weeks { contributionDays { date contributionCount weekday } }
        }
      }
    }
  }`,
  { login: username }
);

let commits = 0;
for (const year of user.contributionsCollection.contributionYears) {
  const data = await gql(
    `query($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) { contributionsCollection(from: $from, to: $to) { totalCommitContributions } }
    }`,
    { login: username, from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` }
  );
  commits += data.user.contributionsCollection.totalCommitContributions;
}

const repos = [];
let cursor = null;
do {
  const data = await gql(
    `query($login: String!, $cursor: String) {
      user(login: $login) {
        repositories(first: 100, after: $cursor, ownerAffiliations: OWNER, privacy: PUBLIC) {
          pageInfo { hasNextPage endCursor }
          nodes {
            name isFork stargazerCount pushedAt
            languages(first: 50) { edges { size node { name } } }
          }
        }
      }
    }`,
    { login: username, cursor }
  );
  const page = data.user.repositories;
  repos.push(...page.nodes);
  cursor = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
} while (cursor);

const languages = {};
for (const repo of repos.filter((r) => !r.isFork)) {
  for (const { size, node } of repo.languages.edges) {
    languages[node.name] = (languages[node.name] ?? 0) + size;
  }
}

const calendar = user.contributionsCollection.contributionCalendar;
const out = {
  commits,
  pullRequests: user.pullRequests.totalCount,
  issues: user.issues.totalCount,
  stars: repos.reduce((sum, r) => sum + r.stargazerCount, 0),
  repos: repos.length,
  followers: user.followers.totalCount,
  languages,
  total: calendar.totalContributions,
  days: calendar.weeks.flatMap((w) => w.contributionDays),
  pushedAt: Object.fromEntries(repos.map((r) => [r.name, r.pushedAt])),
};

await mkdir(new URL("./data/", import.meta.url), { recursive: true });
await writeFile(new URL("./data/github.json", import.meta.url), JSON.stringify(out, null, 2));
console.log(`Saved data for ${username}: ${out.total} contributions, ${out.repos} repos.`);
