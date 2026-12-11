// One issue or pull request: its facts, its description, its conversation.
import { div } from "gpui-kit";
import { h_flex, v_flex, TextView } from "gpui-base";
import { ago, reviewWord, stateBadge, checksLine, diffLine, commentsLine, problem } from "../lib/format.js";
import { badge, chip, notice, waiting } from "./kit.js";

const markdown = (id, text) => TextView.markdown(id, text).selectable(true);

function pullFacts(t, pull) {
  const words = [diffLine(pull), reviewWord(pull.review), checksLine(pull.checks)].filter(Boolean);
  return v_flex().gap(4).text_size(12).text_color(t.muted)
    .child(h_flex().flex_wrap().gap(6).items_center()
      .child(div().px(6).py(1).rounded(4).bg(t.raised).child(pull.head))
      .child(div().text_color(t.dim).child("into"))
      .child(div().px(6).py(1).rounded(4).bg(t.raised).child(pull.base)))
    .child(div().child(words.join(" · ")));
}

function said(t, comment, index, now) {
  return v_flex().flex_none().rounded(8).border(1).border_color(t.border).overflow_hidden()
    .child(h_flex().px(10).py(6).gap(6).items_center().bg(t.surface).border_b(1).border_color(t.border).text_size(12)
      .child(div().font_semibold().child(comment.author))
      .when(Boolean(comment.tag), (el) => el.child(div().text_color(t.muted).child(comment.tag)))
      .child(div().flex_1().min_w(0).text_right().text_color(t.dim).child(`${ago(comment.at, now)} ago`)))
    .child(div().px(10).py(8).child(comment.body
      ? markdown(`ghub-said-${index}`, comment.body)
      : div().text_size(12).text_color(t.dim).child("No text.")));
}

function page(t, item, now) {
  const people = item.assignees.length ? ` · assigned to ${item.assignees.join(", ")}` : "";
  return v_flex().id("ghub-detail").flex_1().min_h(0).overflow_y_scrollbar().px(16).py(14).gap(12)
    .child(div().flex_none().text_size(15).font_semibold().child(item.title))
    .child(h_flex().flex_none().flex_wrap().gap(8).items_center().text_size(12).text_color(t.muted)
      .child(badge(t, stateBadge(item)))
      .child(`${item.author} opened this ${ago(item.createdAt, now)} ago${people}`))
    .when(Boolean(item.pull), (el) => el.child(pullFacts(t, item.pull)))
    .when(item.labels.length > 0, (el) => el.child(h_flex().flex_none().flex_wrap().gap(6).children(item.labels.map((label) => chip(t, label)))))
    .child(div().flex_none().pt(12).border_t(1).border_color(t.border).child(item.body
      ? markdown("ghub-body", item.body)
      : div().text_size(12).text_color(t.dim).child("No description.")))
    .child(div().flex_none().pt(12).border_t(1).border_color(t.border).text_size(12).font_medium().text_color(t.muted)
      .child(commentsLine(item.comments.length)))
    .children(item.comments.map((comment, index) => said(t, comment, index, now)));
}

export function detailBody({ t, entry, now }) {
  if (entry.detail) return page(t, entry.detail, now);
  if (entry.error) return notice(t, problem(entry.error));
  return waiting(t, `Loading #${entry.item.number}…`);
}
