import { readFile, writeFile, mkdir } from 'node:fs/promises';

const token = process.env.GITHUB_TOKEN;
const config = JSON.parse(await readFile(new URL('config.json', import.meta.url)));
const login = config.username;

if (!token) {
  console.log('No GITHUB_TOKEN set, skipping fetch. The cards will use sample data.');
} else if (!login || login === 'your-username') {
  console.log('Set "username" in profile/config.json first. Skipping fetch.');
} else {
  await main();
}

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `bearer ${token}`, 'user-agent': 'profile-cards' },
    body: JSON.stringify({ query, variables }),
  });
  const body = await res.json();
  if (!res.ok || body.errors) throw new Error(JSON.stringify(body.errors ?? body));
  return body.data;
}

async function main() {
  const { user } = await gql(`query($login:String!){ user(login:$login){
    followers{totalCount} pullRequests{totalCount} issues{totalCount}
    contributionsCollection{ contributionYears
      contributionCalendar{ totalContributions weeks{ contributionDays{ date contributionCount contributionLevel weekday } } } }
  } }`, { login });

  let commits = 0;
  for (const year of user.contributionsCollection.contributionYears) {
    const d = await gql(`query($login:String!,$from:DateTime!,$to:DateTime!){ user(login:$login){
      contributionsCollection(from:$from,to:$to){ totalCommitContributions } } }`,
      { login, from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` });
    commits += d.user.contributionsCollection.totalCommitContributions;
  }

  let after = null, stars = 0, repos = 0;
  const languages = {};
  do {
    const d = await gql(`query($login:String!,$after:String){ user(login:$login){
      repositories(first:100, after:$after, ownerAffiliations:OWNER, isFork:false, privacy:PUBLIC){
        totalCount pageInfo{hasNextPage endCursor}
        nodes{ stargazerCount languages(first:20){ edges{ size node{name} } } } } } }`, { login, after });
    const page = d.user.repositories;
    repos = page.totalCount;
    for (const repo of page.nodes) {
      stars += repo.stargazerCount;
      for (const { size, node } of repo.languages.edges) languages[node.name] = (languages[node.name] ?? 0) + size;
    }
    after = page.pageInfo.hasNextPage ? page.pageInfo.endCursor : null;
  } while (after);

  const calendar = user.contributionsCollection.contributionCalendar;
  const data = {
    commits, stars, repos, languages,
    pullRequests: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    followers: user.followers.totalCount,
    total: calendar.totalContributions,
    weeks: calendar.weeks.map((w) => w.contributionDays),
  };
  await mkdir(new URL('data/', import.meta.url), { recursive: true });
  await writeFile(new URL('data/github.json', import.meta.url), JSON.stringify(data));
  console.log(`Saved data for ${login}.`);
}
