import { homeDir } from '@tauri-apps/api/path';
import { open } from '@tauri-apps/plugin-dialog';
import { useState } from 'react';

type SelectionType = "directory" | "file";

const getPaths = async (selectionType: SelectionType): Promise<string[] | null> => {
    const home = await homeDir();

    return await open({
        title: `Select ${selectionType}`,
        defaultPath: home,
        directory: selectionType === "directory",
        multiple: true,
        recursive: selectionType === "file",
    });
};

export const Generation = () => {
    const [directories, setDirectories] = useState<string[]>([]);
    const [files, setFiles] = useState<string[]>([]);

    const handleGetPaths = async (selectionType: SelectionType) => {
        const selectedPaths: string[] | null = await getPaths(selectionType);

        if (selectedPaths === null) return;

        if (selectionType === "directory") {
            setDirectories(selectedPaths);
        } else {
            setFiles(selectedPaths);
        }
    };

    return (
        <div className="bg-white mx-[20%] my-5 p-3">
            <h1 className="text-2xl font-bold">Generation</h1>
            <hr className="border-black" />

            {/* テストを生成したいファイルが含まれるファイル / ディレクトリを選択する */}
            {/* ディレクトリ選択 */}
            <button className="bg-yellow-500 text-white m-2 p-1 rounded" onClick={() => handleGetPaths("directory")}>
                Select directory
            </button>

            {/* ファイル選択 */}
            <button className="bg-sky-500 text-white m-2 p-1 rounded" onClick={() => handleGetPaths("file")}>
                Select file
            </button>

            {/* 選択したディレクトリの一覧を表示 */}
            {/* TODO: ディレクトリの選択を解除できるようにする */}
            <h2 className="font-bold">Directories</h2>
            <ul className="max-h-96 overflow-y-auto border rounded">
                {directories.map(directory => (
                    <li key={directory} className="px-3 py-2 border-b break-all hover:bg-gray-100">
                        {directory}
                    </li>
                ))}
            </ul>
        </div>
    );
};
