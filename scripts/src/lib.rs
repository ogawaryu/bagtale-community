//! Code shared by the project scripts in `src/bin/`.

use anyhow::{Context, Result, bail};
use std::path::Path;

/// Reads a dotenv file into `(name, value)` pairs, in file order.
///
/// Supports what `.env.example` uses: `NAME=value` lines, `#` comments, blank lines, an optional
/// `export ` prefix, and values wrapped in single or double quotes.
pub fn read_env_file(path: &Path) -> Result<Vec<(String, String)>> {
    let text =
        std::fs::read_to_string(path).with_context(|| format!("reading {}", path.display()))?;
    parse_env(&text).with_context(|| format!("parsing {}", path.display()))
}

/// Parses dotenv text; see [`read_env_file`].
pub fn parse_env(text: &str) -> Result<Vec<(String, String)>> {
    let mut vars = Vec::new();
    for (index, line) in text.lines().enumerate() {
        let line = line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        let line = line.strip_prefix("export ").unwrap_or(line);
        let Some((name, value)) = line.split_once('=') else {
            bail!("line {}: expected NAME=value", index + 1);
        };
        let name = name.trim();
        if name.is_empty() {
            bail!("line {}: missing variable name", index + 1);
        }
        vars.push((name.to_string(), unquote(value.trim()).to_string()));
    }
    Ok(vars)
}

fn unquote(value: &str) -> &str {
    for quote in ['"', '\''] {
        if let Some(inner) = value
            .strip_prefix(quote)
            .and_then(|rest| rest.strip_suffix(quote))
        {
            return inner;
        }
    }
    value
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_names_values_and_comments() {
        let vars = parse_env(
            "# comment\n\nPOSTGRES_DB=adventure\nexport PORT = 3000\nURL=http://a=b\nEMPTY=\n",
        )
        .unwrap();
        assert_eq!(
            vars,
            [
                ("POSTGRES_DB".into(), "adventure".into()),
                ("PORT".into(), "3000".into()),
                ("URL".into(), "http://a=b".into()),
                ("EMPTY".into(), String::new()),
            ]
        );
    }

    #[test]
    fn strips_matching_quotes() {
        let vars = parse_env("A=\"x y\"\nB='z'\nC=\"open\n").unwrap();
        assert_eq!(vars[0].1, "x y");
        assert_eq!(vars[1].1, "z");
        assert_eq!(vars[2].1, "\"open");
    }

    #[test]
    fn rejects_lines_without_equals() {
        assert!(parse_env("NOPE\n").is_err());
        assert!(parse_env("=value\n").is_err());
    }
}
