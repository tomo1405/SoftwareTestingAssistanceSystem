export function Home() {
  return (
    <section aria-labelledby="how-to-use">
      <h2 id="how-to-use">How to use</h2>
      <hr />
      <dl>
        <dt>Test Generation</dt>
        <dd>Start llama-server from Generation, then select Python files or directories to generate pytest tests.</dd>
        <dt>Test Execution</dt>
        <dd>Run pytest for the selected project and review the results.</dd>
        <dt>Test Evaluation</dt>
        <dd>Measure line and branch coverage and the mutation score.</dd>
      </dl>
    </section>
  );
}
