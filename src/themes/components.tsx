import {
  autocompleteClasses,
  Components,
  nativeSelectClasses,
  Theme,
} from "@mui/material";

import { Icon } from "src/icons";
import { IconChevronDown } from "src/icons/ic-chevron-down";

import { palette } from "./palette";
import { shadows } from "./shadows";
import { CHART_TOOLTIP_CLASS } from "./tooltip";
import { typography } from "./typography";

const NativeSelectIcon = (props: $IntentionalAny) => {
  // we need to display the icon inside a container to be able to put
  // the 24x24 icon into a 40x42 container
  return (
    <div {...props}>
      <IconChevronDown />
    </div>
  );
};

export const components = (theme: Theme): Components => ({
  MuiTooltip: {
    styleOverrides: {
      tooltip: {
        backgroundColor: palette.background.paper,
        ...typography.caption,
        borderRadius: 2, // sm border radius
        boxShadow: shadows[4],
        color: palette.text.primary,
      },
      arrow: {
        color: palette.background.paper,
      },
    },
  },
  MuiAutocomplete: {
    styleOverrides: {
      root: {
        "& .MuiOutlinedInput-root": {
          padding: "0px 8px",
          paddingRight: 40,
        },
        "& .MuiOutlinedInput-root.MuiInputBase-sizeSmall": {
          padding: "0px 8px",
          paddingRight: 40,
        },
        "& .MuiAutocomplete-popupIndicator": {
          width: "auto",
          height: "auto",
        },
      },
      popper: {
        zIndex: 1300,
      },
      noOptions: {
        ...typography.h6,
      },
      paper: {
        boxShadow: shadows[3],
        borderRadius: 2,
        backgroundColor: palette.background.paper,
        // MUI sizes the popper to the anchor's clientWidth, which excludes the 1px borders
        width: "calc(100% + 2px)",
      },
      listbox: {
        [`& .${autocompleteClasses.groupLabel}`]: {
          ...typography.h6,
          fontWeight: 400,
          color: palette.text[500],
          padding: "10px 16px",
          borderBottom: `1px solid ${palette.monochrome[300]}`,
          margin: 0,
        },
        [`& .${autocompleteClasses.groupUl}`]: {
          padding: 0,
          "&:not(:last-child)": {
            borderBottom: `1px solid ${palette.monochrome[200]}`,
          },
        },
        fontSize: "14px",
        overflowY: "auto",

        padding: 0,
        "& .MuiAutocomplete-option": {
          padding: "10px 16px",
          ...typography.h6,
          color: palette.text.primary,
          "&:hover": {
            backgroundColor: palette.secondary[50],
          },

          "&[aria-selected='true']": {
            backgroundColor: "transparent",
            "&:hover": {
              backgroundColor: palette.secondary[50],
            },
            "&.Mui-focused": {
              backgroundColor: "transparent",
            },
          },
          "&.Mui-disabled": {
            color: palette.secondary[200],
          },
        },
      },
    },
  },
  MuiButtonBase: {
    defaultProps: {
      disableRipple: true,
    },
    styleOverrides: {
      root: {
        textTransform: "none !important",

        "&.Mui-focusVisible": {
          outline: `2px solid ${palette.monochrome[800]}`,
          outlineOffset: 2,
        },

        "& .MuiButton-startIcon": {
          marginRight: 4,
        },

        "& .MuiButton-endIcon": {
          marginLeft: 4,
        },
      },
    },
  },
  MuiNativeSelect: {
    defaultProps: {
      IconComponent: NativeSelectIcon,
      disableUnderline: true,
    },
    styleOverrides: {
      root: {
        "&:before": {
          display: "none",
        },
      },

      select: {
        "&&": {
          paddingRight: `calc(var(--icon-width) + ${theme.spacing(
            2
          )}) !important`,
          paddingLeft: theme.spacing(2),
          height: `var(--select-height)`,
          boxSizing: "border-box",
          fontSize: theme.typography.body1.fontSize,
        },
      },
      icon: {
        width: "var(--icon-width)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: `var(--select-height)`,
        top: 0,
        padding: 8,
        pointerEvents: "none",
        color: palette.text.primary,
        borderLeft: "1px solid",
        borderLeftColor: palette.monochrome[500],
      },
    },
  },
  MuiButton: {
    defaultProps: {
      variant: "contained",
      color: "secondary",
      size: "md",
    },
    styleOverrides: {
      root: ({ ownerState }) => {
        const size = ownerState.size ?? "md";
        const sizeStyles = (() => {
          switch (size) {
            case "sm":
              return {
                padding: "10px 16px",
                ...typography.body3,
                "& .MuiButton-icon": {
                  transform: "scale(0.83)",
                  marginTop: -4,
                  marginBottom: -4,
                },
              };
            case "md":
              return { padding: "10px 20px", ...typography.body2 };
            case "lg":
              return { padding: "10px 20px", ...typography.body1 };
            case "xl":
              return { padding: "10px 20px", ...typography.h3 };
            default: {
              const _exhaustiveCheck: never = size;
              return _exhaustiveCheck;
            }
          }
        })();

        const variant = ownerState.variant ?? "contained";
        const color =
          ownerState.color === "inherit"
            ? "inherit"
            : palette[ownerState.color ?? "primary"];

        const variantColorStyles = (() => {
          if (!color) {
            return {};
          }

          if (color === "inherit") {
            return {
              color: "inherit",
            };
          }

          switch (variant) {
            case "contained":
              return {
                backgroundColor: color.main,
                color: color.light,

                "&:hover": {
                  backgroundColor: color.dark,
                },
                "&.Mui-disabled": {
                  color: color.light,
                  backgroundColor: palette.secondary[200],
                },
              };
            case "outlined":
              return {
                color: color.main,
                borderColor: color.main,

                "&:hover": {
                  borderColor: color.dark,
                  color: color.dark,
                  backgroundColor: "transparent",
                },
                "&.Mui-disabled": {
                  borderColor: palette.secondary[200],
                  color: palette.secondary[200],
                },
              };
            case "text":
              return {
                color: color.main,

                "&:hover": {
                  backgroundColor: "transparent",
                  color: color.dark,
                },
                "&.Mui-disabled": {
                  color: palette.secondary[200],
                },
              };
            default: {
              const _exhaustiveCheck: never = variant;
              return _exhaustiveCheck;
            }
          }
        })();

        return {
          ...sizeStyles,
          ...variantColorStyles,
          borderRadius: 2,
        };
      },
    },
  },
  MuiIconButton: {
    defaultProps: {
      variant: "text",
      color: "secondary",
      size: "md",
    },
    styleOverrides: {
      root: ({ ownerState }) => {
        const size = ownerState.size ?? "md";
        const color =
          ownerState.color === "inherit"
            ? "inherit"
            : palette[ownerState.color ?? "primary"];

        const variant = ownerState.variant ?? "contained";

        const sizeStyles = (() => {
          switch (size) {
            case "sm":
              return {
                width: "40px",
                height: "40px",
                ...typography.body3,

                // icon size 20
                "& svg": {
                  margin: -2,
                },
              };
            case "md":
              return {
                width: "44px",
                height: "44px",
                ...typography.body2,

                // icon size 22
                "& svg": {
                  marginTop: -1,
                },
              };
            case "lg":
              return {
                width: "48px",
                height: "48px",
                ...typography.body1,
              };
            case "xl":
              return {
                width: "52px",
                height: "52px",
                ...typography.h3,
              };
            default: {
              const _exhaustiveCheck: never = size;
              return _exhaustiveCheck;
            }
          }
        })();

        const variantColorStyles = (() => {
          if (!color || color === "inherit") return { color: "inherit" };

          switch (variant) {
            case "contained":
              return {
                backgroundColor: color.main,
                color: color.light,
                "&:hover": {
                  backgroundColor: color.dark,
                },
                "&.Mui-disabled": {
                  backgroundColor: palette.secondary[200],
                  color: color.light,
                },
              };
            case "outlined":
              return {
                color: color.main,
                border: `1px solid ${color.main}`,
                "&:hover": {
                  color: color.dark,
                  backgroundColor: "transparent",
                  borderColor: color.dark,
                },
                "&.Mui-disabled": {
                  borderColor: palette.secondary[200],
                  color: palette.secondary[200],
                },
              };
            case "text":
              return {
                color: color.main,
                "&:hover": {
                  backgroundColor: "transparent",
                  color: color.dark,
                },
                "&.Mui-disabled": {
                  color: palette.secondary[200],
                },
              };
            default: {
              const _exhaustiveCheck: never = variant;
              return _exhaustiveCheck;
            }
          }
        })();

        return {
          ...sizeStyles,
          ...variantColorStyles,
          borderRadius: 2,
        };
      },
    },
  },
  MuiInput: {
    styleOverrides: {
      root: {
        // I do not know why it's not possible to put those styles directly in MuiNativeSelect root
        [`&.${nativeSelectClasses.root}`]: {
          "--select-height": "42px",
          "--icon-width": "40px",
          paddingLeft: "0px",
          boxSizing: "border-box",
          // Without the 1px, the right border is a bit hidden, I do not know why
          width: "calc(100% - 1px)",
        },
      },
    },
  },
  MuiInputBase: {
    styleOverrides: {
      sizeSmall: {
        minHeight: "40px",
        fontSize: "14px",
      },

      root: {
        minHeight: "44px",
        display: "flex",
        alignItems: "center",
        width: "100%",
        border: `1px solid`,
        backgroundColor: palette.background.paper,
        color: palette.text.primary,
        paddingLeft: "16px",
        borderRadius: "2px",
        height: "100%",
        // Single source for border and dropdown arrow colour
        "--input-border-color": palette.monochrome[500],
        borderColor: "var(--input-border-color)",

        "&:hover:not(.Mui-disabled)": {
          "--input-border-color": palette.monochrome[800],
        },

        "& input::placeholder": {
          color: palette.text[500],
        },

        "&.Mui-error": {
          "--input-border-color": palette.error.main,
          color: palette.error.main,
        },

        "&.Mui-disabled": {
          opacity: 1,
          color: palette.secondary[200],
          "--input-border-color": palette.secondary[200],
        },

        "& .MuiAutocomplete-endAdornment": {
          borderLeft: "1px solid",
          borderColor: "var(--input-border-color)",
          marginLeft: "4px",
          paddingLeft: "4px",
          minHeight: "40px",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          "& button": {
            background: "none",
            boxShadow: "none",
            border: "none",
          },
          "& button svg": {
            color: "var(--input-border-color)",
          },
        },

        "& fieldset": {
          display: "none",
        },

        // Show the focus ring on the whole control, not on the inner input
        "& input:focus-visible, & select:focus-visible, & textarea:focus-visible":
          {
            outline: "none !important",
          },
        "&:focus-within": {
          "--input-border-color": palette.monochrome[800],
        },
        "&.Mui-error:focus-within": {
          "--input-border-color": palette.error.main,
        },
      },
    },
  },
  MuiInputLabel: {
    styleOverrides: {
      sizeSmall: {
        [theme.breakpoints.up("sm")]: {
          fontSize: "14px",
        },
      },
    },
  },
  MuiOutlinedInput: {
    styleOverrides: {
      root: {
        borderRadius: 2,
        paddingLeft: 2,
        [theme.breakpoints.up("sm")]: {
          fontSize: "16px",
        },
      },
      sizeSmall: {
        [theme.breakpoints.up("sm")]: {
          fontSize: "14px",
        },
      },
    },
  },
  MuiAccordion: {
    defaultProps: {
      disableGutters: true,
    },
    styleOverrides: {
      root: () => {
        //FIXME: size prop override currently doesn't work for Accordion component

        // const size = ownerState.size ?? "md";
        // const sizeStyles = (() => {
        //   switch (size) {
        //     case "md":
        //       return {
        //         ".MuiAccordionSummary-root": {
        //           padding: "12px 4px",
        //           ...typography.h5,
        //         },
        //         ".MuiCollapse-root": {
        //           ...typography.body2,
        //         },
        //       };

        //     case "xl":
        //       return {
        //         ".MuiAccordionSummary-root": {
        //           padding: "12px 20px",
        //           ...typography.h3,
        //         },
        //         ".MuiCollapse-root": {
        //           ...typography.body1,
        //         },
        //       };
        //     default:
        //       const _exhaustiveCheck: never = size;
        //       return _exhaustiveCheck;
        //   }
        // })();

        return {
          // ...sizeStyles,

          ".MuiCollapse-root": {
            ...typography.body2,
          },
          borderTop: `1px solid ${palette.monochrome[200]}`,
          "&.Mui-expanded": {
            margin: 0,
            borderTop: `1px solid ${palette.monochrome[200]}`,
          },
          ".MuiAccordionSummary-root": {
            padding: "12px 4px",
            ...typography.h5,
            mb: 2,
            color: palette.tertiary.main,
            "&:hover": {
              color: palette.tertiary.dark,
            },
            fontWeight: 700,
          },
          ".MuiAccordionDetails-root": {
            padding: "0px 12px 40px 12px",
          },
        };
      },
    },
  },
  MuiAccordionSummary: {
    defaultProps: {
      expandIcon: <Icon name="chevrondown" />,
    },
  },
  MuiChip: {
    defaultProps: {
      size: "md",
      deleteIcon: <Icon name="cancel" strokeWidth={"3px"} />,
    },
    styleOverrides: {
      root: ({ ownerState }) => {
        const size = ownerState.size ?? "md";
        const sizeStyles = (() => {
          switch (size) {
            case "xs":
              return { padding: "4px 8px", ...typography.caption };
            case "sm":
              return { padding: "4px 12px", ...typography.body3 };
            case "md":
              return { padding: "4px 12px", ...typography.body2 };
            case "lg":
              return { padding: "4px 16px", ...typography.body1 };
            case "xl":
              return { padding: "4px 16px", ...typography.h3 };
            default: {
              const _exhaustiveCheck: never = size;
              return _exhaustiveCheck;
            }
          }
        })();

        const interactive = Boolean(
          !ownerState.disabled && (ownerState.clickable || ownerState.onDelete)
        );

        return {
          ...sizeStyles,
          width: "fit-content",
          height: "fit-content",
          color: palette.text.primary,
          cursor: interactive ? "pointer" : "default",
          backgroundColor: palette.secondary[50],
          ...(interactive
            ? {
                "&:hover": {
                  backgroundColor: palette.secondary[100],
                },
              }
            : {}),
          "&.Mui-disabled": {
            opacity: 1,
            backgroundColor: palette.secondary[50],
            border: `1px solid ${palette.secondary[100]}`,
            color: palette.secondary[200],
            "& .MuiChip-deleteIcon": {
              color: palette.secondary[200],
            },
          },
        };
      },
      label: {
        padding: 0,
        lineHeight: "inherit",
      },
      deleteIcon: ({ ownerState }) => {
        const sizeStyles = (() => {
          switch (ownerState.size) {
            case "xs":
              return { width: 16, height: 16 };
            case "sm":
            case "md":
            case "lg":
            case "xl":
              return { width: 24, height: 24 };
            default:
              return {};
          }
        })();

        return {
          ...sizeStyles,
          color: palette.text.primary,
          marginRight: 0,
          marginLeft: "4px",
        };
      },
    },
  },

  MuiLink: {
    defaultProps: {
      size: "md",
      underline: "none",
    },
    styleOverrides: {
      root: ({ ownerState }) => {
        const size = ownerState.size ?? "md";
        const sizeStyles = (() => {
          switch (size) {
            case "sm":
              return typography.body3;
            case "md":
              return typography.body2;
            case "lg":
              return typography.body1;
            case "xl":
              return typography.h3;
            default: {
              const _exhaustiveCheck: never = size;
              return _exhaustiveCheck;
            }
          }
        })();

        return {
          ...sizeStyles,
          minWidth: 0,
        };
      },
    },
  },

  MuiTypography: {
    styleOverrides: {
      root: {
        fontWeight: 400,
      },
    },
  },
  MuiCssBaseline: {
    styleOverrides: `
        html {
          margin: 0;
          padding: 0;
          font-family: "NotoSans";
          -webkit-overflow-scrolling: touch;
          -ms-overflow-style: -ms-autohiding-scrollbar;
        }

        :focus-visible {
          outline: 2px solid ${palette.monochrome[800]} !important;
          outline-offset: 2px;
        }

        fieldset {
          border: none;
        }

        /* The TanStack tooltip host is a popover; its UA overflow: auto
           would clip the card shadow and add scrollbars for the triangle. */
        .${CHART_TOOLTIP_CLASS} {
          overflow: visible;
        }
  
        @font-face {
          font-family: "NotoSans";
          font-display: swap;
          font-style: normal;
          font-weight: 300;
          src: url("/fonts/NotoSans-Light.woff2") format("woff2");
        }
        
        @font-face {
          font-family: "NotoSans";
          font-display: swap;
          font-style: italic;
          font-weight: 300;
          src: url("/fonts/NotoSans-LightItalic.woff2") format("woff2");
        }
  
        @font-face {
          font-family: "NotoSans";
          font-display: swap;
          font-style: normal;
          font-weight: 400;
          src: url("/fonts/NotoSans-Regular.woff2") format("woff2");
        }
        
        @font-face {
          font-family: "NotoSans";
          font-display: swap;
          font-style: italic;
          font-weight: 400;
          src: url("/fonts/NotoSans-Italic.woff2") format("woff2");
        }
  
        @font-face {
          font-family: "NotoSans";
          font-display: swap;
          font-style: normal;
          font-weight: 700;
          src: url("/fonts/NotoSans-Bold.woff2") format("woff2");
        }
  
        @font-face {
          font-family: "NotoSans";
          font-display: swap;
          font-style: italic;
          font-weight: 700;
          src: url("/fonts/NotoSans-BoldItalic.woff2") format("woff2");
        }
        `,
  },
});
