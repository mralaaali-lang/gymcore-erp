import { Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import { execFile, spawn } from 'child_process';
import { randomUUID } from 'crypto';
import logger from '../config/logger';
import { logPlatformAudit } from '../utils/platformAudit';

const BACKUPS_DIR = path.resolve(__dirname, '../../../backups/versions');
const DEPLOY_DIR = path.resolve(__dirname, '../../..');

// Ensure backup directory exists
if (!fs.existsSync(BACKUPS_DIR)) {
  fs.mkdirSync(BACKUPS_DIR, { recursive: true });
}

// ─── Helpers ────────────────────────────────────────────────

function getDeployedVersion(): string {
  try {
    const pkg = JSON.parse(fs.readFileSync(path.join(DEPLOY_DIR, 'package.json'), 'utf-8'));
    return pkg.version || '0.0.0';
  } catch {
    return '0.0.0';
  }
}

function listVersions(): { folder: string; timestamp: string; version: string; sizeBytes: number }[] {
  if (!fs.existsSync(BACKUPS_DIR)) return [];
  return fs.readdirSync(BACKUPS_DIR).map((folder) => {
    const stat = fs.statSync(path.join(BACKUPS_DIR, folder));
    const version = folder.includes('v') ? folder.split('_')[0] : 'unknown';
    return {
      folder,
      timestamp: stat.birthtime.toISOString(),
      version,
      sizeBytes: getFolderSize(path.join(BACKUPS_DIR, folder)),
    };
  }).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}

function getFolderSize(dir: string): number {
  try {
    let total = 0;
    const files = fs.readdirSync(dir, { withFileTypes: true });
    for (const file of files) {
      const full = path.join(dir, file.name);
      if (file.isFile()) total += fs.statSync(full).size;
      else if (file.isDirectory()) total += getFolderSize(full);
    }
    return total;
  } catch {
    return 0;
  }
}

// Only allow safe folder names: alphanumeric, underscore, hyphen, dot
const SAFE_FOLDER_RE = /^[a-zA-Z0-9_.-]+$/;

/**
 * Builds are run through this, never through a shell: `execFile` with
 * `shell: false` means the arguments cannot be reinterpreted as shell syntax,
 * and the child runs detached from the request so the event loop stays free.
 */
function runBuild(): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    execFile(
      'npm',
      ['run', 'build'],
      { cwd: DEPLOY_DIR, timeout: 120_000, shell: false, maxBuffer: 8 * 1024 * 1024 },
      (error, stdout, stderr) => {
        const output = `${stdout || ''}${stderr || ''}`.slice(-2000);
        resolve({ ok: !error, output });
      }
    );
  });
}

// ─── Deploy jobs ────────────────────────────────────────────
// A build takes up to two minutes. Doing that inside the request used to block
// every other request on the process, so the handler now returns 202 with a
// job id and the caller polls GET /ota/deploy/:id.
export interface DeployJob {
  id: string;
  state: 'running' | 'succeeded' | 'failed';
  startedAt: string;
  finishedAt?: string;
  backupFolder: string;
  output?: string;
}

const deployJobs = new Map<string, DeployJob>();

/**
 * The OTA endpoints run a build of the deployment directory. On a container
 * image that ships only the build output there is nothing to build, and an
 * endpoint that shells out on production should be opt-in, so it is closed
 * unless the deployment explicitly turns it on.
 */
export function isOtaDeployEnabled(): boolean {
  return process.env.ALLOW_OTA_DEPLOY === 'true';
}

function resolveBackupPath(folder: string): string | null {
  if (!SAFE_FOLDER_RE.test(folder)) return null;
  const resolved = path.resolve(BACKUPS_DIR, folder);
  if (!resolved.startsWith(path.resolve(BACKUPS_DIR))) return null;
  return resolved;
}

function createBackup(versionLabel: string): string {
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const folderName = `${versionLabel}_${ts}`;
  const backupPath = path.join(BACKUPS_DIR, folderName);
  fs.mkdirSync(backupPath, { recursive: true });

  // Backup key source directories
  const dirsToBackup = ['server/src', 'src'];
  for (const dir of dirsToBackup) {
    const srcDir = path.join(DEPLOY_DIR, dir);
    if (fs.existsSync(srcDir)) {
      copyRecursiveSync(srcDir, path.join(backupPath, dir));
    }
  }

  // Backup package.json files
  for (const pkgFile of ['package.json', 'server/package.json']) {
    const src = path.join(DEPLOY_DIR, pkgFile);
    if (fs.existsSync(src)) {
      const destDir = path.join(backupPath, path.dirname(pkgFile));
      if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
      fs.copyFileSync(src, path.join(backupPath, pkgFile));
    }
  }

  logger.info(`Backup created: ${folderName}`);
  return folderName;
}

function copyRecursiveSync(src: string, dest: string): void {
  if (!fs.existsSync(src)) return;
  if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });

  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyRecursiveSync(srcPath, destPath);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

// ─── Controllers ────────────────────────────────────────────

export const getOtaStatus = async (_req: Request, res: Response): Promise<void> => {
  try {
    const currentVersion = getDeployedVersion();
    const versions = listVersions();

    // الشاشة تبني كارت «إعادة ضبط المشروع» من هنا: لو البوابة مقفولة،
    // الكارت مش بيتعرض أصلًا بدل ما يبان زرار خطر على الإنتاج.
    const resetAvailable = isProjectResetEnabled() && process.platform === 'win32';

    res.status(200).json({
      currentVersion,
      totalBackups: versions.length,
      totalSizeBytes: versions.reduce((acc, v) => acc + v.sizeBytes, 0),
      versions,
      resetAvailable,
      resetConfirmPhrase: resetAvailable ? RESET_CONFIRM_PHRASE : null,
    });
  } catch (error) {
    logger.error('Failed to get OTA status', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to read OTA status.' });
  }
};

export const createOtaBackup = async (req: Request, res: Response): Promise<void> => {
  const { version } = req.body;
  // `version` lands in a folder name, so it has to obey the same rule as any
  // other folder input — otherwise "../.." walks out of the backup directory.
  if (version !== undefined && (typeof version !== 'string' || !SAFE_FOLDER_RE.test(version))) {
    res.status(400).json({ error: 'version may contain only letters, digits, dot, underscore and hyphen.' });
    return;
  }
  const versionLabel = version || `v${getDeployedVersion()}_manual`;

  try {
    const folderName = createBackup(versionLabel);
    res.status(201).json({ success: true, folder: folderName, message: 'Backup created successfully.' });
  } catch (error) {
    logger.error('Failed to create OTA backup', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to create backup.' });
  }
};

export const deployUpdate = async (req: Request, res: Response): Promise<void> => {
  if (!isOtaDeployEnabled()) {
    // Closed by default: the deployment image carries the build output, not
    // the sources, so there is nothing here to build — and an endpoint that
    // runs a build on the server is opt-in, never a default.
    res.status(404).json({ error: 'Not found.' });
    return;
  }

  // `packageUrl` was accepted and then ignored; a value that never reaches the
  // filesystem but looks like it will is exactly how a shell command gets
  // wired in later. Until a real downloader exists, say so.
  if (req.body?.packageUrl !== undefined) {
    res.status(400).json({
      error: 'packageUrl is not supported. This endpoint rebuilds the deployed working copy; it does not download packages.',
    });
    return;
  }

  const running = [...deployJobs.values()].find((job) => job.state === 'running');
  if (running) {
    res.status(409).json({ error: 'A deploy is already running.', jobId: running.id });
    return;
  }

  try {
    const preDeployVersion = `pre-deploy_v${getDeployedVersion()}`;
    const backupFolder = createBackup(preDeployVersion);
    const job: DeployJob = {
      id: randomUUID(),
      state: 'running',
      startedAt: new Date().toISOString(),
      backupFolder,
    };
    deployJobs.set(job.id, job);

    await logPlatformAudit({
      action: 'SETTINGS_UPDATE',
      tableName: 'platform_ota_deploy',
      newValues: { job_id: job.id, backup_folder: backupFolder },
      req,
    });

    // 202 at once; the build runs off the request and the caller polls.
    res.status(202).json({
      success: true,
      jobId: job.id,
      backupFolder,
      statusUrl: `/admin/ota/deploy/${job.id}`,
    });

    void runBuild().then(({ ok, output }) => {
      job.state = ok ? 'succeeded' : 'failed';
      job.finishedAt = new Date().toISOString();
      job.output = output;
      logger[ok ? 'info' : 'error'](`OTA deploy ${job.id} ${job.state}`);
    });
  } catch (error) {
    logger.error('Deploy failed', { error: (error as Error).message });
    res.status(500).json({ error: `Deploy failed: ${(error as Error).message}` });
  }
};

export const getDeployStatus = async (req: Request, res: Response): Promise<void> => {
  if (!isOtaDeployEnabled()) {
    res.status(404).json({ error: 'Not found.' });
    return;
  }
  const job = deployJobs.get(String(req.params.id));
  if (!job) {
    res.status(404).json({ error: 'Unknown deploy job.' });
    return;
  }
  res.status(200).json(job);
};

export const rollbackVersion = async (req: Request, res: Response): Promise<void> => {
  if (!isOtaDeployEnabled()) {
    res.status(404).json({ error: 'Not found.' });
    return;
  }

  const { folder } = req.body;

  if (!folder) {
    res.status(400).json({ error: 'folder name is required.' });
    return;
  }

  const backupPath = resolveBackupPath(folder);
  if (!backupPath || !fs.existsSync(backupPath)) {
    res.status(404).json({ error: `Backup folder '${folder}' not found.` });
    return;
  }

  try {
    // Restore server/src from backup
    const srcBackup = path.join(backupPath, 'server/src');
    if (fs.existsSync(srcBackup)) {
      const targetSrc = path.join(DEPLOY_DIR, 'server/src');
      if (fs.existsSync(targetSrc)) {
        fs.rmSync(targetSrc, { recursive: true });
      }
      copyRecursiveSync(srcBackup, targetSrc);
    }

    // Restore frontend src
    const feBackup = path.join(backupPath, 'src');
    if (fs.existsSync(feBackup)) {
      const targetFe = path.join(DEPLOY_DIR, 'src');
      if (fs.existsSync(targetFe)) {
        fs.rmSync(targetFe, { recursive: true });
      }
      copyRecursiveSync(feBackup, targetFe);
    }

    // Restore package.json files
    for (const pkgFile of ['package.json', 'server/package.json']) {
      const src = path.join(backupPath, pkgFile);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(DEPLOY_DIR, pkgFile));
      }
    }

    // Rebuild — same rule as deploy: no shell, and the request waits for a
    // rollback because the caller needs to know whether the restore held.
    const build = await runBuild();
    if (!build.ok) {
      res.status(500).json({ error: 'Files restored but the rebuild failed.', output: build.output });
      return;
    }

    res.status(200).json({ success: true, message: `Rolled back to version from ${folder}. App rebuilt.`, output: build.output });
  } catch (error) {
    logger.error('Rollback failed', { error: (error as Error).message });
    res.status(500).json({ error: `Rollback failed: ${(error as Error).message}` });
  }
};

export const deleteVersion = async (req: Request, res: Response): Promise<void> => {
  const { folder } = req.body;

  if (!folder) {
    res.status(400).json({ error: 'folder name is required.' });
    return;
  }

  const backupPath = resolveBackupPath(folder);
  if (!backupPath || !fs.existsSync(backupPath)) {
    res.status(404).json({ error: `Backup folder '${folder}' not found.` });
    return;
  }

  try {
    fs.rmSync(backupPath, { recursive: true });
    res.status(200).json({ success: true, message: `Version '${folder}' deleted.` });
  } catch (error) {
    logger.error('Failed to delete version', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to delete backup folder.' });
  }
};

// ─── Full project reset (DEV ONLY, OFF BY DEFAULT) ──────────
// Drops + recreates the local database, re-runs migrations, re-seeds the
// 10 demo gyms and re-bootstraps the super admin — the same steps as
// server/scripts/reset-local.ps1. Runs DETACHED with output to
// backups/reset.log and progress in backups/reset-status.json.
// Returns 202 immediately — poll GET /admin/ota/reset/status.
//
// البوابة مقفولة افتراضيًا: لازم NODE_ENV=development وALLOW_PROJECT_RESET=true
// مع بعض، وسكربت Windows، وتأكيد كتابي في الـbody. أي شرط ناقص = مفيش تصفير.
// (قبل كده كان الشرط `(NODE_ENV || 'development') === 'production'` — لو
// NODE_ENV مش مضبوط على السيرفر بيدخل في وضع التطوير ويسمح بالمسح على الإنتاج.)
export const RESET_CONFIRM_PHRASE = 'RESET PROJECT';

export function isProjectResetEnabled(): boolean {
  return process.env.NODE_ENV === 'development' && process.env.ALLOW_PROJECT_RESET === 'true';
}

export const resetProject = async (req: Request, res: Response): Promise<void> => {
  if (!isProjectResetEnabled()) {
    // على الإنتاج المسار نفسه مش موجود.
    res.status(404).json({ error: 'Not found.' });
    return;
  }

  const typed = String(req.body?.confirm_phrase ?? '').trim();
  if (typed.toUpperCase() !== RESET_CONFIRM_PHRASE) {
    await logPlatformAudit({
      action: 'SETTINGS_UPDATE',
      tableName: 'system_project_reset',
      newValues: { attempted: true, blocked: 'confirm_phrase_missing_or_wrong' },
      req,
    });
    res.status(400).json({ error: `Typed confirmation "${RESET_CONFIRM_PHRASE}" is required.` });
    return;
  }

  if (process.platform !== 'win32') {
    res.status(501).json({
      error: 'The project reset script is Windows-only; nothing was changed on this server.',
    });
    return;
  }

  try {
    const script = path.join(DEPLOY_DIR, 'server', 'scripts', 'reset-local.ps1');
    if (!fs.existsSync(script)) {
      res.status(500).json({ error: 'Reset script not found on this server.' });
      return;
    }

    await logPlatformAudit({
      action: 'SETTINGS_UPDATE',
      tableName: 'system_project_reset',
      newValues: { started: true, confirm_phrase: true },
      req,
    });

    res.status(202).json({
      success: true,
      message: 'Project reset started in background (drop → migrate → seed 10 gyms → admin). Poll reset status; wait ~4 minutes, then refresh and log in again.',
      statusUrl: '/admin/ota/reset/status',
    });
    // Spawn AFTER responding (the script terminates DB connections).
    setTimeout(() => {
      try {
        const logFd = fs.openSync(path.join(DEPLOY_DIR, 'backups', 'reset.log'), 'a');
        const statusPath = path.join(DEPLOY_DIR, 'backups', 'reset-status.json');
        fs.writeFileSync(statusPath, JSON.stringify({ state: 'starting', step: 'spawn', started_at: new Date().toISOString() }));
        const child = spawn('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', script], { detached: true, stdio: ['ignore', logFd, logFd], cwd: DEPLOY_DIR });
        child.unref();
        // Close the parent's copy of the log fd — the child keeps its own
        // duplicate. Holding it open would lock the file and kill the
        // script's transcript instantly (Windows sharing violation).
        try { fs.closeSync(logFd); } catch { /* ignore */ }
        logger.warn('Project reset triggered via OTA (pid detached)', { pid: child.pid });
      } catch (e) {
        logger.error('Failed to spawn project reset', { error: (e as Error).message });
      }
    }, 1500);
  } catch (error) {
    logger.error('Failed to start project reset', { error: (error as Error).message });
    res.status(500).json({ error: 'Failed to start project reset.' });
  }
};

// ─── Reset status (poll while a reset runs) ────────────────────
export const getResetStatus = async (_req: Request, res: Response): Promise<void> => {
  try {
    const statusPath = path.join(DEPLOY_DIR, 'backups', 'reset-status.json');
    const logPath = path.join(DEPLOY_DIR, 'backups', 'reset.log');
    let status: Record<string, unknown> = { state: 'idle' };
    if (fs.existsSync(statusPath)) {
      try { status = JSON.parse(fs.readFileSync(statusPath, 'utf-8')); } catch { /* ignore */ }
    }
    let logTail: string[] = [];
    if (fs.existsSync(logPath)) {
      const lines = fs.readFileSync(logPath, 'utf-8').split(/\r?\n/);
      logTail = lines.slice(-15);
    }
    res.json({ data: { ...status, logTail } });
  } catch (error) {
    res.status(500).json({ error: 'Failed to read reset status.' });
  }
};
