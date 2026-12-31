import { appendFileSync } from 'node:fs';
import type { FullResult, Reporter, Suite } from '@playwright/test/reporter';

/** Lists the scenarios with their results on the page of the GitHub workflow run. */
export default class Summary implements Reporter {
  #suite?: Suite;

  onBegin(_config: unknown, suite: Suite) {
    this.#suite = suite;
  }

  onEnd({ status }: FullResult) {
    if (!process.env.GITHUB_STEP_SUMMARY) return;
    const scenarios = (this.#suite?.allTests() ?? []).map((test) => {
      const issue = test.annotations.find(({ type }) => type === 'issue')?.description;
      const passed = test.expectedStatus === 'failed' ? `⚠️ known problem: ${issue}` : '✅ passed';
      const result = { expected: passed, unexpected: '❌ failed', flaky: '❌ failed', skipped: '⚪ not run' };
      return `| ${test.title} | ${result[test.outcome()]} |`;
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
  }
}
