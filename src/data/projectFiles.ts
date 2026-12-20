export interface ProjectFile {
  path: string;
  category: 'Build & CI' | 'Configuration' | 'Java Source' | 'JUnit 5 Tests' | 'Documentation';
  language: string;
  content: string;
}

const rawRoot = import.meta.glob(['../pom.xml', '../run.sh', '../README.md', '../.github/workflows/ci.yml'], {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const rawMainRes = import.meta.glob('./main/resources/**/*', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const rawMainJava = import.meta.glob('./main/java/**/*.java', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

const rawTestJava = import.meta.glob('./test/java/**/*.java', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function normalizePath(key: string): string {
  if (key.startsWith('../')) return key.slice(3);
  if (key.startsWith('./')) return `src/${key.slice(2)}`;
  return key;
}

function detectLanguage(path: string): string {
  if (path.endsWith('.java')) return 'java';
  if (path.endsWith('.xml')) return 'xml';
  if (path.endsWith('.yml') || path.endsWith('.yaml')) return 'yaml';
  if (path.endsWith('.properties')) return 'properties';
  if (path.endsWith('.sh')) return 'bash';
  if (path.endsWith('.md')) return 'markdown';
  return 'text';
}

function detectCategory(path: string): ProjectFile['category'] {
  if (path === 'README.md') return 'Documentation';
  if (path.startsWith('src/main/resources/')) return 'Configuration';
  if (path.startsWith('src/main/java/')) return 'Java Source';
  if (path.startsWith('src/test/java/')) return 'JUnit 5 Tests';
  return 'Build & CI';
}

const CATEGORY_ORDER: ProjectFile['category'][] = [
  'Build & CI',
  'Configuration',
  'Java Source',
  'JUnit 5 Tests',
  'Documentation',
];

export const PROJECT_FILES: ProjectFile[] = [
  ...Object.entries(rawRoot),
  ...Object.entries(rawMainRes),
  ...Object.entries(rawMainJava),
  ...Object.entries(rawTestJava),
]
  .map(([key, content]) => {
    const path = normalizePath(key);
    return {
      path,
      category: detectCategory(path),
      language: detectLanguage(path),
      content: typeof content === 'string' ? content : String(content),
    };
  })
  .sort((a, b) => {
    const ca = CATEGORY_ORDER.indexOf(a.category);
    const cb = CATEGORY_ORDER.indexOf(b.category);
    if (ca !== cb) return ca - cb;
    return a.path.localeCompare(b.path);
  });

export const APPLICATION_PROPERTIES_TEXT =
  PROJECT_FILES.find((f) => f.path === 'src/main/resources/application.properties')?.content ?? '';
