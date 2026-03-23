import fs from 'fs';
import path from 'path';
import { createReadStream } from 'fs';
import type { ArtifactAnalysis, ArtifactType, TargetOS, TargetArch } from '@docker-toolkit/types';
import { logger } from '../logger';

const FRAMEWORK_SIGNALS: Record<string, string> = {
  'package.json': 'node',
  'pom.xml': 'java-maven',
  'build.gradle': 'java-gradle',
  'requirements.txt': 'python',
  'Pipfile': 'python',
  'pyproject.toml': 'python',
  'go.mod': 'go',
  'Cargo.toml': 'rust',
  'composer.json': 'php',
  'Gemfile': 'ruby',
  'mix.exs': 'elixir',
  'build.sbt': 'scala',
  'project.clj': 'clojure',
  'MANIFEST.MF': 'java',
  'web.xml': 'java-servlet',
  'application.properties': 'spring-boot',
  'application.yml': 'spring-boot',
  'next.config.js': 'nextjs',
  'next.config.ts': 'nextjs',
  'nuxt.config.ts': 'nuxtjs',
  'angular.json': 'angular',
  'vite.config.ts': 'vite',
};

const PORT_PATTERNS = [
  /port["\s:=]+(\d{4,5})/gi,
  /listen["\s:=]+(\d{4,5})/gi,
  /EXPOSE\s+(\d{4,5})/gi,
  /:\s*(\d{4,5})/g,
];

export class ArtifactAnalysisService {
  async analyze(filePath: string, originalName: string): Promise<ArtifactAnalysis> {
    const stats = fs.statSync(filePath);
    const ext = path.extname(originalName).toLowerCase();
    const artifactType = this.detectType(filePath, originalName, ext);

    const base: ArtifactAnalysis = {
      artifactType,
      detectedLanguage: 'unknown',
      detectedFramework: null,
      targetOS: 'unknown',
      targetArch: 'unknown',
      entrypoint: null,
      exposedPorts: [],
      detectedDependencies: [],
      configFiles: [],
      hasStartScript: false,
      frameworkSignals: [],
      runtimeRequired: null,
      staticBinary: false,
      originalName,
      sizeBytes: stats.size,
    };

    try {
      switch (artifactType) {
        case 'zip':
        case 'jar':
        case 'war':
          return await this.analyzeZipLike(filePath, base, artifactType);
        case 'tar':
        case 'tar.gz':
        case 'tar.bz2':
        case 'tar.xz':
          return await this.analyzeTar(filePath, base);
        case 'binary':
          return await this.analyzeBinary(filePath, base);
        case 'deb':
          return { ...base, detectedLanguage: 'native', targetOS: 'linux', runtimeRequired: null };
        case 'rpm':
          return { ...base, detectedLanguage: 'native', targetOS: 'linux', runtimeRequired: null };
        default:
          return base;
      }
    } catch (err) {
      logger.error('Artifact analysis error', { error: (err as Error).message });
      return base;
    }
  }

  private detectType(filePath: string, originalName: string, ext: string): ArtifactType {
    const name = originalName.toLowerCase();
    if (name.endsWith('.tar.gz') || name.endsWith('.tgz')) return 'tar.gz';
    if (name.endsWith('.tar.bz2')) return 'tar.bz2';
    if (name.endsWith('.tar.xz')) return 'tar.xz';
    if (ext === '.tar') return 'tar';
    if (ext === '.jar') return 'jar';
    if (ext === '.war') return 'war';
    if (ext === '.deb') return 'deb';
    if (ext === '.rpm') return 'rpm';
    if (ext === '.appimage') return 'appimage';
    if (ext === '.whl') return 'whl';
    if (ext === '.gem') return 'gem';
    if (ext === '.zip') return 'zip';

    // Check magic bytes for binary detection
    try {
      const buf = Buffer.alloc(4);
      const fd = fs.openSync(filePath, 'r');
      fs.readSync(fd, buf, 0, 4, 0);
      fs.closeSync(fd);

      // ELF magic
      if (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) {
        return 'binary';
      }
      // PE magic (Windows exe)
      if (buf[0] === 0x4d && buf[1] === 0x5a) {
        return 'binary';
      }
      // Mach-O magic
      if (
        (buf[0] === 0xce || buf[0] === 0xcf) &&
        buf[1] === 0xfa &&
        buf[2] === 0xed &&
        buf[3] === 0xfe
      ) {
        return 'binary';
      }
    } catch { /* skip */ }

    return 'unknown';
  }

  private async analyzeZipLike(
    filePath: string,
    base: ArtifactAnalysis,
    type: ArtifactType
  ): Promise<ArtifactAnalysis> {
    // Dynamic import to avoid issues if adm-zip not available
    let AdmZip: typeof import('adm-zip');
    try {
      AdmZip = (await import('adm-zip')).default as unknown as typeof import('adm-zip');
    } catch {
      return base;
    }

    const zip = new (AdmZip as unknown as new (path: string) => { getEntries: () => Array<{ entryName: string; getData: () => Buffer }> })(filePath);
    const entries = zip.getEntries();
    const fileNames = entries.map((e) => e.entryName);
    const signals: string[] = [];
    const configFiles: string[] = [];
    let entrypoint: string | null = null;
    const ports: number[] = [];

    for (const fileName of fileNames) {
      const baseName = path.basename(fileName);

      // Framework detection
      if (FRAMEWORK_SIGNALS[baseName]) {
        signals.push(FRAMEWORK_SIGNALS[baseName]);
      }

      // Config files
      if (
        baseName.endsWith('.yaml') ||
        baseName.endsWith('.yml') ||
        baseName.endsWith('.properties') ||
        baseName.endsWith('.env') ||
        baseName.endsWith('.json')
      ) {
        configFiles.push(fileName);
      }

      // Start scripts
      if (['start.sh', 'entrypoint.sh', 'docker-entrypoint.sh', 'run.sh'].includes(baseName)) {
        base.hasStartScript = true;
        entrypoint = fileName;
      }

      // JAR-specific: read MANIFEST.MF
      if (type === 'jar' && fileName === 'META-INF/MANIFEST.MF') {
        try {
          const manifestEntry = entries.find((e) => e.entryName === 'META-INF/MANIFEST.MF');
          if (manifestEntry) {
            const content = manifestEntry.getData().toString('utf8');
            const mainClass = content.match(/Main-Class:\s*(.+)/)?.[1]?.trim();
            if (mainClass) entrypoint = mainClass;
          }
        } catch { /* skip */ }
      }

      // Port detection in config files
      if (configFiles.includes(fileName)) {
        try {
          const entry = entries.find((e) => e.entryName === fileName);
          if (entry) {
            const content = entry.getData().toString('utf8');
            for (const pattern of PORT_PATTERNS) {
              const matches = [...content.matchAll(pattern)];
              for (const match of matches) {
                const port = parseInt(match[1], 10);
                if (port > 1024 && port < 65535 && !ports.includes(port)) {
                  ports.push(port);
                }
              }
            }
          }
        } catch { /* skip */ }
      }
    }

    const language = this.inferLanguageFromSignals(signals);
    const framework = signals[0] ?? null;
    const runtimeRequired = this.inferRuntime(language, type);

    return {
      ...base,
      artifactType: type,
      detectedLanguage: language,
      detectedFramework: framework,
      frameworkSignals: [...new Set(signals)],
      configFiles: configFiles.slice(0, 10),
      entrypoint,
      exposedPorts: ports.slice(0, 5),
      runtimeRequired,
      fileCount: fileNames.length,
    };
  }

  private async analyzeTar(filePath: string, base: ArtifactAnalysis): Promise<ArtifactAnalysis> {
    // Basic tar analysis — list files
    const fileNames: string[] = [];
    const { spawn } = await import('child_process');

    await new Promise<void>((resolve) => {
      const proc = spawn('tar', ['-tf', filePath]);
      let output = '';
      proc.stdout.on('data', (d: Buffer) => { output += d.toString(); });
      proc.on('close', () => {
        fileNames.push(...output.split('\n').filter(Boolean));
        resolve();
      });
      proc.on('error', () => resolve());
    });

    const signals: string[] = [];
    for (const fileName of fileNames) {
      const baseName = path.basename(fileName);
      if (FRAMEWORK_SIGNALS[baseName]) signals.push(FRAMEWORK_SIGNALS[baseName]);
    }

    const language = this.inferLanguageFromSignals(signals);
    return {
      ...base,
      detectedLanguage: language,
      frameworkSignals: [...new Set(signals)],
      runtimeRequired: this.inferRuntime(language, base.artifactType),
      fileCount: fileNames.length,
    };
  }

  private async analyzeBinary(filePath: string, base: ArtifactAnalysis): Promise<ArtifactAnalysis> {
    const buf = Buffer.alloc(20);
    const fd = fs.openSync(filePath, 'r');
    fs.readSync(fd, buf, 0, 20, 0);
    fs.closeSync(fd);

    // ELF
    if (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) {
      const elfClass = buf[4]; // 1 = 32-bit, 2 = 64-bit
      const machine = buf[18] | (buf[19] << 8);

      let arch: TargetArch = 'unknown';
      if (machine === 0x3e) arch = 'amd64';      // x86-64
      else if (machine === 0xb7) arch = 'arm64';   // AArch64
      else if (machine === 0x28) arch = 'arm/v7';  // ARM
      else if (machine === 0x03) arch = 'x86';     // x86

      // Check if static by looking for interpreter in ELF
      const isStatic = await this.isElfStatic(filePath);

      return {
        ...base,
        artifactType: 'binary',
        detectedLanguage: 'native',
        targetOS: 'linux',
        targetArch: arch,
        staticBinary: isStatic,
        runtimeRequired: isStatic ? null : 'libc',
      };
    }

    // PE (Windows)
    if (buf[0] === 0x4d && buf[1] === 0x5a) {
      return {
        ...base,
        artifactType: 'binary',
        detectedLanguage: 'native',
        targetOS: 'windows',
        staticBinary: false,
      };
    }

    // Mach-O (macOS)
    if ((buf[0] === 0xce || buf[0] === 0xcf) && buf[1] === 0xfa) {
      return {
        ...base,
        artifactType: 'binary',
        detectedLanguage: 'native',
        targetOS: 'macos',
        staticBinary: false,
      };
    }

    return base;
  }

  private async isElfStatic(filePath: string): Promise<boolean> {
    const { spawn } = await import('child_process');
    return new Promise((resolve) => {
      const proc = spawn('file', [filePath]);
      let output = '';
      proc.stdout.on('data', (d: Buffer) => { output += d.toString(); });
      proc.on('close', () => {
        resolve(output.includes('statically linked'));
      });
      proc.on('error', () => resolve(false));
    });
  }

  private inferLanguageFromSignals(signals: string[]): string {
    if (signals.includes('node') || signals.includes('nextjs') || signals.includes('vite')) return 'node';
    if (signals.includes('python')) return 'python';
    if (signals.includes('java-maven') || signals.includes('java-gradle') || signals.includes('java') || signals.includes('spring-boot')) return 'java';
    if (signals.includes('go')) return 'go';
    if (signals.includes('rust')) return 'rust';
    if (signals.includes('php')) return 'php';
    if (signals.includes('ruby')) return 'ruby';
    return 'unknown';
  }

  private inferRuntime(language: string, _type: ArtifactType): string | null {
    switch (language) {
      case 'node': return 'node';
      case 'python': return 'python';
      case 'java': return 'jre';
      case 'go': return null; // usually static
      case 'rust': return null; // usually static
      case 'php': return 'php-fpm';
      case 'ruby': return 'ruby';
      default: return null;
    }
  }
}

export const artifactService = new ArtifactAnalysisService();
