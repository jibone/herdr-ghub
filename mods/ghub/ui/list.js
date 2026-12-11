// The list: the Issues / Pull requests switch and one row per open item.
import { div } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { ago, reviewWord, stateBadge } from "../lib/format.js";
import { icon, chip, notice } from "./kit.js";

// id (the list model's side), the words on the pill, the kind of item in it.
export const TABS = [["issues", "Issues", "issue"], ["prs", "Pull requests", "pr"]];
const EMPTY = { issues: "No open issues", prs: "No open pull requests" };

const pill = (t, { id, name, count, on, pick }) => h_flex().id(`ghub-tab-${id}`).h(26).px(9).gap(6).flex_none().items_center().rounded(6)
  .text_size(12).bg(on ? t.selected : t.background).text_color(on ? t.foreground : t.muted)
  .hover((s) => s.bg(t.hover)).on_click((_e, cx) => pick(id, cx))
  .child(name).child(div().text_size(11).text_color(t.dim).child(String(count)));

function facts(item, now) {
  const words = [`#${item.number}`, item.author, ago(item.updatedAt, now)];
  if (item.draft) words.push("draft");
  const review = reviewWord(item.review);
  if (review && !item.draft) words.push(review);
  return words.filter(Boolean).join(" · ");
}

function row(t, item, now, open) {
  const state = stateBadge(item);
  return h_flex().id(`ghub-${item.kind}-${item.number}`).w_full().flex_none().px(14).py(9).gap(10).items_start()
    .border_b(1).border_color(t.border).cursor_pointer().hover((s) => s.bg(t.hover))
    .on_click((_e, cx) => open(item, cx))
    .child(div().pt(2).flex_none().child(icon(item.kind).size(15).text_color(t[state.color])))
    .child(v_flex().flex_1().min_w(0).gap(4)
      .child(div().child(item.title))
      .child(h_flex().flex_wrap().gap(6).items_center().text_size(11.5).text_color(t.dim)
        .child(facts(item, now))
        .when(item.comments > 0, (el) => el.child(h_flex().gap(3).items_center().child(icon("comment").size(12)).child(String(item.comments))))
        .children(item.labels.map((label) => chip(t, label)))));
}

export function listBody({ t, list, tab, now, pick, open }) {
  const side = list[tab];
  const more = side.total - side.items.length;
  const rows = side.items.length
    ? v_flex().id(`ghub-rows-${tab}`).flex_1().min_h(0).overflow_y_scrollbar()
      .children(side.items.map((item) => row(t, item, now, open)))
      .when(more > 0, (el) => el.child(div().flex_none().px(14).py(10).text_size(11.5).text_color(t.dim)
        .child(`${more} more on GitHub: these are the ${side.items.length} updated last.`)))
    : notice(t, { title: EMPTY[tab] });
  return v_flex().flex_1().min_h(0)
    .child(h_flex().h(38).flex_none().px(10).gap(4).items_center().border_b(1).border_color(t.border)
      .children(TABS.map(([id, name]) => pill(t, { id, name, count: list[id].total, on: id === tab, pick }))))
    .child(rows);
}
