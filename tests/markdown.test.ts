import * as fs from "node:fs";
import * as path from "node:path";
import { describe, expect, it } from "vitest";
import { blocksToMarkdown, markdownToBlocks } from "../src/index";
import type { Block } from "../src/types";

const fixturesDir = path.join(__dirname, "fixtures");
const reverseMentions = JSON.parse(
	fs.readFileSync(path.join(fixturesDir, "mentions.reversed.json"), "utf-8"),
);

describe("blocksToMarkdown", () => {
	it("renders Markdown-friendly syntax from section mrkdwn and rich_text blocks", () => {
		const blocks: Block[] = [
			{
				type: "header",
				text: { type: "plain_text", text: "Title" },
			},
			{
				type: "section",
				text: {
					type: "mrkdwn",
					text: "Hello *bold*, _italic_, ~strike~, `code`, <https://example.com|link>, <@U12345>, <!here>",
				},
			},
			{
				type: "rich_text",
				elements: [
					{
						type: "rich_text_list",
						style: "bullet",
						indent: 0,
						elements: [
							{
								type: "rich_text_section",
								elements: [{ type: "text", text: "First item" }],
							},
						],
					},
					{
						type: "rich_text_list",
						style: "bullet",
						indent: 1,
						elements: [
							{
								type: "rich_text_section",
								elements: [{ type: "text", text: "Nested item" }],
							},
						],
					},
				],
			},
			{
				type: "rich_text",
				elements: [
					{
						type: "rich_text_quote",
						elements: [{ type: "text", text: "Quoted text" }],
					},
				],
			},
			{
				type: "rich_text",
				elements: [
					{
						type: "rich_text_preformatted",
						elements: [{ type: "text", text: "const x = 1;" }],
					},
				],
			},
		];

		expect(blocksToMarkdown(blocks)).toBe(
			[
				"# Title",
				"",
				"Hello **bold**, *italic*, ~strike~, `code`, [link](<https://example.com>), <@U12345>, <!here>",
				"",
				"- First item",
				"  - Nested item",
				"",
				"> Quoted text",
				"",
				"```",
				"const x = 1;",
				"```",
			].join("\n"),
		);
	});

	it("renders visible mention names when reverse mention options are supplied", () => {
		const blocks: Block[] = [
			{
				type: "section",
				text: {
					type: "mrkdwn",
					text: "Hello <@U12345>, join <#C00001>, ask <!subteam^S12345>, notify <!subteam^T123456>, format <@S12345>, ping <@here>",
				},
			},
			{
				type: "rich_text",
				elements: [
					{
						type: "rich_text_section",
						elements: [
							{ type: "user", user_id: "U12345" },
							{ type: "text", text: " in " },
							{ type: "channel", channel_id: "C00001" },
							{ type: "text", text: " with " },
							{ type: "usergroup", usergroup_id: "S12345" },
							{ type: "text", text: " and " },
							{ type: "team", team_id: "T123456" },
						],
					},
				],
			},
		];

			expect(blocksToMarkdown(blocks, { mentions: reverseMentions })).toBe(
			[
				"Hello @jdoe, join #general, ask @devs, notify @T123456, format @devs, ping <@here>",
				"",
				"@jdoe in #general with @devs and @T123456",
			].join("\n"),
		);
	});

	it("renders data_table blocks back to a markdown table", () => {
		const blocks = markdownToBlocks(
			"| Name | Amount | Stage |\n| --- | --- | --- |\n| Alpha | 10 | **Won** |",
		);
		expect(blocksToMarkdown(blocks)).toBe(
			["| Name | Amount | Stage |", "| --- | --- | --- |", "| Alpha | 10 | **Won** |"].join(
				"\n",
			),
		);
	});

	it("round-trips data_table blocks with mixed cell types", () => {
		const markdown =
			"| Name | Amount | Stage |\n| --- | --- | --- |\n| Alpha | 10 | **Won** |\n| Bravo | 2.5 | Waiting on *review* |";
		const blocks = markdownToBlocks(markdown);
		const roundTripped = markdownToBlocks(blocksToMarkdown(blocks));
		expect(roundTripped).toEqual(blocks);
	});

	it("round-trips the rich_text fixture output", () => {
		const jsonPath = path.join(fixturesDir, "output_rich_text.json");
		const expectedBlocks = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));

		const markdown = blocksToMarkdown(expectedBlocks);
		const roundTripped = markdownToBlocks(markdown, {
			detectColors: true,
			preferSectionBlocks: false,
		});

		expect(roundTripped).toEqual(expectedBlocks);
	});

	it("round-trips the section fixture output", () => {
		const jsonPath = path.join(fixturesDir, "output_sections.json");
		const expectedBlocks = JSON.parse(fs.readFileSync(jsonPath, "utf-8"));

		const markdown = blocksToMarkdown(expectedBlocks);
		const roundTripped = markdownToBlocks(markdown, {
			detectColors: true,
			preferSectionBlocks: true,
		});

		expect(roundTripped).toEqual(expectedBlocks);
	});

	describe("literal Markdown syntax", () => {
		it.each([
			["emphasis in a quote", "> quote with \\*star\\*"],
			["emphasis in a table cell", "| Expr |\n| --- |\n| 2\\*3\\*4 |"],
			["a bullet marker", "\\- not a list"],
			["a lone asterisk", "\\*"],
			["an ordered list marker", "1\\. not a list"],
			["a heading marker", "\\# not a heading"],
			["a thematic break", "\\---"],
			["a table", "a | b\n\\--- | ---"],
			["a link", "\\[text](https://example.com)"],
			["inline code", "\\`not code\\`"],
			["strikethrough", "\\~not struck\\~"],
			["an entity", "\\&copy; 2026"],
			["a backslash", "a \\\\* b"],
			["a marker in a list item", "- \\- not nested"],
			["a format-wrapped list marker", "**1\\. not a list**"],
			["a trailing heading sequence", "# C \\#"],
		])("round-trips %s", (_name, markdown) => {
			for (const preferSectionBlocks of [true, false]) {
				const options = { preferSectionBlocks };
				const blocks = markdownToBlocks(markdown, options);
				expect(markdownToBlocks(blocksToMarkdown(blocks), options)).toEqual(
					blocks,
				);
			}
		});

		it("round-trips a quote marker in rich_text", () => {
			const options = { preferSectionBlocks: false };
			const blocks = markdownToBlocks("\\> not a quote", options);
			expect(markdownToBlocks(blocksToMarkdown(blocks), options)).toEqual(
				blocks,
			);
		});

		it("keeps a quote in section mrkdwn", () => {
			expect(
				blocksToMarkdown([
					{ type: "section", text: { type: "mrkdwn", text: "> quoted" } },
				]),
			).toBe("> quoted");
		});

		it.each(["]", "*", "_", "~"])("keeps %s after a bare host out of the URL", (mark) => {
			const text = `${mark}https://example.com${mark}`;
			const markdown = blocksToMarkdown([
				{
					type: "rich_text",
					elements: [
						{ type: "rich_text_section", elements: [{ type: "text", text }] },
					],
				},
			]);
			expect(markdown).not.toContain("example.com\\");
		});

		it("round-trips HTML in rich_text", () => {
			// Section mrkdwn is excluded because `<b>` is Slack link syntax there.
			const options = { preferSectionBlocks: false };
			const blocks = markdownToBlocks("\\<b>not HTML\\</b>", options);
			const markdown = blocksToMarkdown(blocks);
			expect(markdown).toBe("\\<b>not HTML\\</b>");
			expect(markdownToBlocks(markdown, options)).toEqual(blocks);
		});

		it("leaves characters that are already inert unescaped", () => {
			const text =
				"snake_case, 2 * 3, C#, a-b, 1.5, R&D, x < y, C:\\new, https://example.com/a_/b";
			const blocks: Block[] = [
				{
					type: "rich_text",
					elements: [
						{ type: "rich_text_section", elements: [{ type: "text", text }] },
					],
				},
				{ type: "section", text: { type: "mrkdwn", text } },
			];
			expect(blocksToMarkdown(blocks)).toBe(`${text}\n\n${text}`);
		});

		it("does not escape code", () => {
			const code = "a*b*c [x] _y_ \\*";
			const blocks: Block[] = [
				{
					type: "rich_text",
					elements: [
						{
							type: "rich_text_section",
							elements: [{ type: "text", text: code, style: { code: true } }],
						},
						{
							type: "rich_text_preformatted",
							elements: [{ type: "text", text: code }],
						},
					],
				},
			];
			expect(blocksToMarkdown(blocks)).toBe(
				`\`${code}\`\n\n\`\`\`\n${code}\n\`\`\``,
			);
		});

		it("keeps mrkdwn entities so they decode to the characters Slack shows", () => {
			expect(
				blocksToMarkdown([
					{
						type: "section",
						text: { type: "mrkdwn", text: "&lt;b&gt; &amp; &copy;" },
					},
				]),
			).toBe("&lt;b&gt; &amp; \\&copy;");
		});

		it("escapes link labels", () => {
			expect(
				blocksToMarkdown([
					{
						type: "rich_text",
						elements: [
							{
								type: "rich_text_section",
								elements: [
									{ type: "link", url: "https://example.com", text: "a] *b*" },
								],
							},
						],
					},
				]),
			).toBe("[a\\] \\*b\\*](<https://example.com>)");
		});
	});
});
