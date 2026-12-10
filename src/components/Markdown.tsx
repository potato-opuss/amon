import React from 'react';
import {Platform, StyleSheet, Text, View} from 'react-native';
import {colors, fonts} from '../theme';

type Props = {
  text: string;
  dim?: boolean;
};

type Block =
  | {type: 'heading'; level: number; text: string}
  | {type: 'paragraph'; text: string}
  | {type: 'bullets'; items: string[]}
  | {type: 'ordered'; items: string[]}
  | {type: 'quote'; text: string}
  | {type: 'code'; text: string; lang: string}
  | {type: 'rule'};

const INLINE = /(\*\*[^*\n]+\*\*|__[^_\n]+__|\*[^*\n]+\*|_[^_\n]+_|`[^`\n]+`|\[[^\]]+\]\([^)]+\))/g;

function renderInline(source: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  INLINE.lastIndex = 0;
  let index = 0;

  while ((match = INLINE.exec(source)) !== null) {
    if (match.index > last) {
      nodes.push(source.slice(last, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${index++}`;
    if (token.startsWith('**') || token.startsWith('__')) {
      nodes.push(
        <Text key={key} style={styles.bold}>
          {token.slice(2, -2)}
        </Text>,
      );
    } else if (token.startsWith('`')) {
      nodes.push(
        <Text key={key} style={styles.codeInline}>
          {token.slice(1, -1)}
        </Text>,
      );
    } else if (token.startsWith('[')) {
      const label = token.replace(/^\[([^\]]+)\].*$/, '$1');
      nodes.push(
        <Text key={key} style={styles.link}>
          {label}
        </Text>,
      );
    } else {
      nodes.push(
        <Text key={key} style={styles.italic}>
          {token.slice(1, -1)}
        </Text>,
      );
    }
    last = match.index + token.length;
  }
  if (last < source.length) {
    nodes.push(source.slice(last));
  }
  return nodes.length > 0 ? nodes : [source];
}

function parse(text: string): Block[] {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;

  const isSpecial = (line: string) =>
    /^\s*```/.test(line) ||
    /^\s{0,3}#{1,6}\s+/.test(line) ||
    /^\s*([-*+]|\d+[.)])\s+/.test(line) ||
    /^\s*>\s?/.test(line) ||
    /^\s*(---+|___+|\*\*\*+)\s*$/.test(line);

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === '') {
      i += 1;
      continue;
    }

    if (/^\s*```/.test(line)) {
      const lang = line.replace(/^\s*```/, '').trim();
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !/^\s*```/.test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push({type: 'code', text: body.join('\n'), lang});
      continue;
    }

    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.*)$/);
    if (heading) {
      blocks.push({
        type: 'heading',
        level: heading[1].length,
        text: heading[2].replace(/\s+#+\s*$/, '').trim(),
      });
      i += 1;
      continue;
    }

    if (/^\s*(---+|___+|\*\*\*+)\s*$/.test(line)) {
      blocks.push({type: 'rule'});
      i += 1;
      continue;
    }

    if (/^\s*>\s?/.test(line)) {
      const body: string[] = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
        body.push(lines[i].replace(/^\s*>\s?/, ''));
        i += 1;
      }
      blocks.push({type: 'quote', text: body.join('\n')});
      continue;
    }

    if (/^\s*([-*+])\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*+])\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*([-*+])\s+/, ''));
        i += 1;
      }
      blocks.push({type: 'bullets', items});
      continue;
    }

    if (/^\s*\d+[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ''));
        i += 1;
      }
      blocks.push({type: 'ordered', items});
      continue;
    }

    const paragraph: string[] = [line];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !isSpecial(lines[i])
    ) {
      paragraph.push(lines[i]);
      i += 1;
    }
    blocks.push({type: 'paragraph', text: paragraph.join('\n')});
  }

  return blocks;
}

export function Markdown({text, dim = false}: Props) {
  const blocks = React.useMemo(() => parse(text), [text]);
  const textStyle = dim ? styles.textDim : styles.text;

  return (
    <View>
      {blocks.map((block, index) => {
        const key = `b-${index}`;
        switch (block.type) {
          case 'heading': {
            const size =
              block.level === 1 ? 21 : block.level === 2 ? 19 : block.level === 3 ? 17 : 15;
            return (
              <Text
                key={key}
                selectable
                style={[
                  styles.heading,
                  {fontSize: size},
                  block.level > 2 && styles.headingSmall,
                ]}>
                {renderInline(block.text, key)}
              </Text>
            );
          }
          case 'code':
            return (
              <View key={key} style={styles.codeBlock}>
                {block.lang ? <Text style={styles.codeLang}>{block.lang}</Text> : null}
                <Text selectable style={styles.codeText}>
                  {block.text}
                </Text>
              </View>
            );
          case 'rule':
            return <View key={key} style={styles.rule} />;
          case 'quote':
            return (
              <View key={key} style={styles.quote}>
                <Text selectable style={[textStyle, styles.quoteText]}>
                  {renderInline(block.text, key)}
                </Text>
              </View>
            );
          case 'bullets':
            return (
              <View key={key} style={styles.list}>
                {block.items.map((item, itemIndex) => (
                  <View key={`${key}-${itemIndex}`} style={styles.listRow}>
                    <View style={styles.bullet} />
                    <Text selectable style={[textStyle, styles.listText]}>
                      {renderInline(item, `${key}-${itemIndex}`)}
                    </Text>
                  </View>
                ))}
              </View>
            );
          case 'ordered':
            return (
              <View key={key} style={styles.list}>
                {block.items.map((item, itemIndex) => (
                  <View key={`${key}-${itemIndex}`} style={styles.listRow}>
                    <Text style={styles.number}>{itemIndex + 1}.</Text>
                    <Text selectable style={[textStyle, styles.listText]}>
                      {renderInline(item, `${key}-${itemIndex}`)}
                    </Text>
                  </View>
                ))}
              </View>
            );
          default:
            return (
              <Text key={key} selectable style={[textStyle, styles.paragraph]}>
                {renderInline(block.text, key)}
              </Text>
            );
        }
      })}
    </View>
  );
}

const mono = Platform.select({android: 'monospace', default: 'Courier'});

const styles = StyleSheet.create({
  text: {
    color: colors.ink,
    fontSize: 15,
    lineHeight: 23,
  },
  textDim: {
    color: colors.inkDim,
    fontSize: 14,
    lineHeight: 21,
  },
  paragraph: {
    marginBottom: 8,
  },
  heading: {
    fontFamily: fonts.display,
    color: colors.ink,
    letterSpacing: 0.3,
    marginTop: 6,
    marginBottom: 8,
  },
  headingSmall: {
    fontFamily: fonts.body,
    fontWeight: '600',
  },
  bold: {
    fontWeight: '700',
  },
  italic: {
    fontStyle: 'italic',
  },
  codeInline: {
    fontFamily: mono,
    fontSize: 13,
    color: colors.gold,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  link: {
    color: colors.goldSoft,
    textDecorationLine: 'underline',
  },
  codeBlock: {
    backgroundColor: 'rgba(0,0,0,0.35)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.lineSoft,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 10,
  },
  codeLang: {
    color: colors.inkFaint,
    fontSize: 9,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  codeText: {
    fontFamily: mono,
    color: '#CFC7B4',
    fontSize: 12.5,
    lineHeight: 19,
  },
  rule: {
    height: 1,
    backgroundColor: colors.line,
    marginVertical: 10,
  },
  quote: {
    borderLeftWidth: 2,
    borderLeftColor: colors.goldSoft,
    paddingLeft: 12,
    marginBottom: 8,
  },
  quoteText: {
    color: colors.inkDim,
    fontStyle: 'italic',
  },
  list: {
    marginBottom: 8,
    gap: 5,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  bullet: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.goldSoft,
    marginTop: 9,
    marginRight: 10,
  },
  number: {
    color: colors.goldSoft,
    fontSize: 13,
    lineHeight: 23,
    width: 22,
  },
  listText: {
    flex: 1,
  },
});
