import { type Component } from "solid-js";

type CodeBlockProps = {
  code: string;
  language: string;
};

/**
 * Plain code display. solid-prism-editor (the previous syntax-highlighting
 * editor) has no Solid 2.0 build yet — swap it back in when one ships.
 */
export const CodeBlock: Component<CodeBlockProps> = (props) => {
  return (
    <div class="rounded-lg border border-gray-200 bg-gray-900">
      <pre class="m-0 overflow-x-auto rounded-lg p-4 text-sm leading-relaxed text-gray-100">
        <code data-language={props.language}>{props.code}</code>
      </pre>
    </div>
  );
};
