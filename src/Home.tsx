export const Home = () => {
    return(
        <>
            <div className="bg-white mx-[20%] my-5 w-auto">
                <div className="p-3">
                    <h2 className="text-2xl font-bold">How to use</h2>
                    <hr className="border-black" />
                    <div className="m-1">
                    <p>This app has the following four features :</p>
                    <dl className="[&>dt]:font-bold [&>dd]:ml-4">
                        <dt>Test Generation</dt>
                        <dd>
                        Use <code className="text-sm font-mono px-1 py-0.5 rounded">llama.cpp</code> to generate unit tests for the specified code under test.
                        </dd>

                        <dt>Test Execution</dt>
                        <dd>
                        Test are run based on the specified test faramework.
                        </dd>

                        <dt>Test Evaluation</dt>
                        <dd>
                        You can view the quality analysis results for previously executed tests.
                        </dd>
                    </dl>
                    </div>
                </div>
            </div>
        </>
    );
};