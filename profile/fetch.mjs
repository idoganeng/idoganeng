import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const configPath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'config.json');
const config = JSON.parse(await readFile(configPath, 'utf8'));
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const token = process.env.GITHUB_TOKEN;

if (!token) {
  console.log('GITHUB_TOKEN is not set; keeping profile data unavailable for now.');
  process.exit(0);
}

const repositoryFields = `
  name
  description
  url
  stargazerCount
  primaryLanguage { name color }
  languages(first: 100, orderBy: { field: SIZE, direction: DESC }) {
    edges {
      size
      node { name color }
    }
  }
`;
const query = `
  query ProfileData($login: String!) {
    user(login: $login) {
      followers { totalCount }
      contributionsCollection {
        totalCommitContributions
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              contributionCount
              date
              weekday
            }
          }
        }
      }
      repositories(
        first: 100
        ownerAffiliations: OWNER
        privacy: PUBLIC
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        totalCount
        pageInfo { hasNextPage endCursor }
        nodes {
          ...RepositoryFields
        }
      }
      pullRequests(first: 1) { totalCount }
      issues(first: 1) { totalCount }
    }
  }
  fragment RepositoryFields on Repository {
    ${repositoryFields}
  }
`;

const repositoryPageQuery = `
  query RepositoryPage($login: String!, $cursor: String!) {
    user(login: $login) {
      repositories(
        first: 100
        after: $cursor
        ownerAffiliations: OWNER
        privacy: PUBLIC
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        pageInfo { hasNextPage endCursor }
        nodes { ...RepositoryFields }
      }
    }
  }
  fragment RepositoryFields on Repository {
    ${repositoryFields}
  }
`;

async function request(queryText, variables) {
  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'idoganeng-profile-cards'
    },
    body: JSON.stringify({ query: queryText, variables })
  });
  if (!response.ok) {
    throw new Error(`GitHub GraphQL request failed (${response.status}): ${await response.text()}`);
  }
  const result = await response.json();
  if (result.errors?.length) {
    throw new Error(`GitHub GraphQL returned errors: ${result.errors.map((error) => error.message).join('; ')}`);
  }
  return result;
}

const result = await request(query, { login: config.username });

const user = result.data?.user;
if (!user) {
  throw new Error('GitHub GraphQL did not return the configured public user.');
}

const repositoryNodes = [...user.repositories.nodes];
let repositoryPage = user.repositories.pageInfo;
while (repositoryPage.hasNextPage) {
  const page = await request(repositoryPageQuery, { login: config.username, cursor: repositoryPage.endCursor });
  const connection = page.data?.user?.repositories;
  if (!connection) throw new Error('GitHub GraphQL did not return the next repository page.');
  repositoryNodes.push(...connection.nodes);
  repositoryPage = connection.pageInfo;
}

const repositories = repositoryNodes.map((repository) => ({
  name: repository.name,
  description: repository.description,
  url: repository.url,
  stars: repository.stargazerCount,
  primaryLanguage: repository.primaryLanguage,
  languages: repository.languages.edges.map(({ size, node }) => ({
    name: node.name,
    color: node.color,
    size
  }))
}));
const languageSizes = new Map();
for (const repository of repositories) {
  for (const language of repository.languages) {
    const current = languageSizes.get(language.name) ?? {
      name: language.name,
      color: language.color,
      size: 0
    };
    current.size += language.size;
    languageSizes.set(language.name, current);
  }
}

const profile = {
  fetchedAt: new Date().toISOString(),
  username: config.username,
  followers: user.followers.totalCount,
  contributions: {
    total: user.contributionsCollection.contributionCalendar.totalContributions,
    commits: user.contributionsCollection.totalCommitContributions,
    pullRequests: user.contributionsCollection.totalPullRequestContributions,
    issues: user.contributionsCollection.totalIssueContributions,
    days: user.contributionsCollection.contributionCalendar.weeks.flatMap((week, weekIndex) =>
      week.contributionDays.map((day) => ({ ...day, weekIndex }))
    )
  },
  repositories: {
    count: user.repositories.totalCount,
    stars: repositories.reduce((sum, repository) => sum + repository.stars, 0),
    items: repositories
  },
  pullRequests: user.pullRequests.totalCount,
  issues: user.issues.totalCount,
  languages: [...languageSizes.values()].sort((a, b) => b.size - a.size)
};

const outputPath = path.join(root, 'profile/data/github.json');
await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(profile, null, 2)}\n`, 'utf8');
console.log(`Saved public GitHub profile data to ${outputPath}`);
