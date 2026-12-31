import { appendFileSync } from 'node:fs';
import type { FullResult, Reporter, Suite } from '@playwright/test/reporter';

/** Lists the scenarios on the page of the GitHub workflow run, and fails the run when one did not run. */
export default class Summary implements Reporter {
  #suite?: Suite;

  onBegin(_config: unknown, suite: Suite) {
    this.#suite = suite;
  }

  async onEnd(result: FullResult) {
    const tests = this.#suite?.allTests() ?? [];
    // Playwright passes a run with skipped tests, but a release needs every scenario to run.
    const status = tests.some((test) => test.outcome() === 'skipped') ? 'failed' : result.status;
    if (!process.env.GITHUB_STEP_SUMMARY) return { status };
    const scenarios = tests.map((test) => {
      const issue = test.annotations.find(({ type }) => type === 'issue')?.description;
      const passed = test.expectedStatus === 'failed' ? `⚠️ known problem: ${issue}` : '✅ passed';
      const label = { expected: passed, unexpected: '❌ failed', flaky: '❌ failed', skipped: '⚪ not run' };
      return `| ${test.title} | ${label[test.outcome()]} |`;
    });
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      [
        '## Full app test: ' + (status === 'passed' ? 'passed' : 'failed'),
        '',
        ...(scenarios.length > 0
          ? ['| Scenario | Result |', '| --- | --- |', ...scenarios]
          : ['No scenario ran. The log of the run says why.']),
        '',
      ].join('\n')
    );
    return { status };
  }
}
