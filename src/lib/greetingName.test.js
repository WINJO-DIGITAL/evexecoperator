import { describe, expect, it } from 'vitest';
import { greetingName } from './greetingName';
import { quoteText } from './operator/quoteText';

describe('greetingName', () => {
  it.each([
    ['MR JOSEPH T EXAMPLE', 'Joseph'],
    ['Wesley Smith', 'Wesley'],
    ['mrs. jane doe', 'Jane'],
    ['Mr Smith', 'Mr Smith'],
    ['MR J EXAMPLE', 'Mr Example'],
    ['Mr & Mrs Smith', 'Mr & Mrs Smith'],
    ['DR SARAH-JANE COLE', 'Sarah-Jane'],
    ["O'NEIL BYRNE", "O'Neil"],
    ['McKenzie Ray', 'McKenzie'],
    ['J Smith', 'J Smith'],
    ['Mr', 'there'],
    ['  ', 'there'],
    [null, 'there'],
  ])('%s is greeted as %s', (typed, greeted) => expect(greetingName(typed)).toBe(greeted));

  it('the quote text greets Joseph, not MR', () => {
    expect(quoteText({ businessName: 'EV Exec', customerName: 'MR JOSEPH T EXAMPLE', price: 200 })).toMatch(/^Hello Joseph, /);
  });
});
