import { icon } from "../../icons";

export function createButton({ iconName, label, value, active }) {
  return `
        <button
          type="button"
          class="toolbar-btn ${active ? "toolbar-btn-active" : ""}"
          data-type="toolbar-btn"
          data-value='${JSON.stringify(value)}'
          title="${label}"
          aria-label="${label}"
          aria-pressed="${active}"
        >
            ${icon(iconName)}
        </button>
`;
}

function createGroup(buttons) {
  return `<div class="toolbar-group">${buttons.map(createButton).join("")}</div>`;
}

export function createToolbar(state) {
  const textStyle = [
    {
      iconName: "bold",
      label: "Bold",
      active: state["fontWeight"] === "bold",
      value: {fontWeight: state['fontWeight'] === 'bold' ? 'normal' : 'bold'},
    },
    {
      iconName: "italic",
      label: "Italic",
      active: state["fontStyle"] === "italic",
      value: {fontStyle: state['fontStyle'] === 'italic' ? 'normal' : 'italic'},
    },
    {
      iconName: "underline",
      label: "Underline",
      active: state["textDecoration"] === "underline",
      value: {textDecoration: state['textDecoration'] === 'underline' ? 'none' : 'underline'},
    },
  ];

  const alignment = [
    {
      iconName: "alignLeft",
      label: "Align left",
      active: state["textAlign"] === "left",
      value: { textAlign: "left" },
    },
    {
      iconName: "alignCenter",
      label: "Align center",
      active: state["textAlign"] === "center",
      value: { textAlign: "center" },
    },
    {
      iconName: "alignRight",
      label: "Align right",
      active: state["textAlign"] === "right",
      value: { textAlign: "right" },
    },
  ];

  return [textStyle, alignment].map(createGroup).join("");
}
