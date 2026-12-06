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
    const [isChecked, setIsChecked] = useState<string[]>([]);

    const handleGetPaths = async (selectionType: SelectionType) => {
        const selectedPaths: string[] | null = await getPaths(selectionType);

        if (selectedPaths === null) return;

        if (selectionType === "directory") {
            setDirectories(prev => [...new Set([...prev, ...selectedPaths])]);
        } else {
            setFiles(prev => [...new Set([...prev, ...selectedPaths])]);
        }
    };

    const handleCheckbox = (e: React.ChangeEvent<HTMLInputElement>) => {
        const { value, checked } = e.target;

        setIsChecked((prev) =>
            checked
                ? [...prev, value]
                : prev.filter(item => item !== value)
        );
    };

    return (
        <div className="bg-white mx-[20%] my-5 p-3">
            <h1 className="text-2xl font-bold">Generation</h1>
            <hr className="border-black" />

            {/* テストを生成したいファイルが含まれるファイル / ディレクトリを選択する */}
            {/* ディレクトリ選択 */}
            <div className="flex items-center m-2 gap-2">
                <button className="bg-yellow-500 text-white p-1 rounded" onClick={() => handleGetPaths("directory")}>
                    Select directory
                </button>

                {/* ファイル選択 */}
                <button className="bg-sky-500 text-white p-1 rounded" onClick={() => handleGetPaths("file")}>
                    Select file
                </button>

                <button className="bg-red-500 text-white p-1 rounded ml-auto">
                    Delete
                </button>
            </div>

            {/* 選択したディレクトリの一覧を表示 */}
            {/* TODO: ディレクトリの選択を解除できるようにする */}
            <h2 className="font-bold">Directories ({directories.length})</h2>
            {
                directories.length !== 0
                    ? (
                        <ul className="max-h-96 overflow-y-auto border rounded">
                            <details>
                                <summary className="m-1">Selected</summary>
                                {directories.map(directory => (
                                    <label key={directory}>
                                        <li className="px-3 py-2 border-b break-all hover:bg-gray-100">
                                            <input
                                                type="checkbox"
                                                value={directory}
                                                checked={isChecked.includes(directory)}
                                                className="m-1 w-4 h-4 border border-default-medium rounded-xs bg-neutral-secondary-medium focus:ring-2 focus:ring-brand-soft"
                                                onChange={handleCheckbox}
                                            />
                                            {directory}
                                        </li>
                                    </label>
                                ))}
                            </details>
                        </ul>)
                    : ""
            }

            {isChecked.map(item => (
                <p key={item}>{item}</p>
            ))}

            {/* 選択したファイルの一覧を表示 */}
            {/* TODO: ファイルの選択を解除できるようにする */}


        </div>
    );
};
