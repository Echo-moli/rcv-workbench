import { spawnSync } from 'node:child_process';
import process from 'node:process';

const isWin = process.platform === 'win32';

const steps = [
  { name: 'TypeScript 类型检查', args: ['run', 'typecheck'] },
  { name: 'Vitest 自动化回归测试', args: ['run', 'test'] },
  { name: 'Vite 生产构建与代码分割校验', args: ['run', 'build'] },
];

for (const step of steps) {
  console.log(`\n[quality-gate] >>> ${step.name}`);
  const result = isWin
    ? spawnSync('cmd.exe', ['/d', '/s', '/c', 'npm', ...step.args], {
        stdio: 'inherit',
        env: {
          ...process.env,
          NODE_OPTIONS: [process.env.NODE_OPTIONS, '--no-experimental-webstorage']
            .filter(Boolean)
            .join(' ')
            .trim(),
        },
      })
    : spawnSync('npm', step.args, {
        stdio: 'inherit',
        env: {
          ...process.env,
          NODE_OPTIONS: [process.env.NODE_OPTIONS, '--no-experimental-webstorage']
            .filter(Boolean)
            .join(' ')
            .trim(),
        },
      });
  if (result.status !== 0) {
    console.error(`\n[quality-gate] FAILED at: ${step.name} (exit=${result.status ?? 1})`);
    process.exit(result.status ?? 1);
  }
}

console.log('\n[quality-gate] ALL CHECKS PASSED.');
