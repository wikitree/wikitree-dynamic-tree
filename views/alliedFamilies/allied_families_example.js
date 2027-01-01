/*
 * Allied Families example: the Darwin, Wedgwood, Allen and Farrer families.
 * Typed in from published family histories for testing. Not fetched from WikiTree, so it has no WikiTree IDs and a few
 * dates may be approximate.
 */

// [id, first, last, gender, birth, death, father, mother]
const PEOPLE = [
    [1, "Josiah", "Wedgwood", "M", 1730, 1795, 0, 0],
    [2, "Sarah", "Wedgwood", "F", 1734, 1815, 0, 0],
    [3, "Susannah", "Wedgwood", "F", 1765, 1817, 1, 2],
    [4, "John", "Wedgwood", "M", 1766, 1844, 1, 2],
    [5, "Josiah (II)", "Wedgwood", "M", 1769, 1843, 1, 2],
    [6, "Thomas", "Wedgwood", "M", 1771, 1805, 1, 2],
    [7, "Catherine", "Wedgwood", "F", 1774, 1823, 1, 2],
    [8, "Sarah", "Wedgwood", "F", 1776, 1856, 1, 2],
    [20, "Erasmus", "Darwin", "M", 1731, 1802, 0, 0],
    [21, "Mary", "Howard", "F", 1740, 1770, 0, 0],
    [22, "Charles", "Darwin", "M", 1758, 1778, 20, 21],
    [23, "Erasmus", "Darwin", "M", 1759, 1799, 20, 21],
    [24, "Robert Waring", "Darwin", "M", 1766, 1848, 20, 21],
    [40, "John Bartlett", "Allen", "M", 1733, 1803, 0, 0],
    [41, "Elizabeth", "Hensleigh", "F", 1738, 1790, 0, 0],
    [42, "Elizabeth (Bessy)", "Allen", "F", 1764, 1846, 40, 41],
    [43, "Catherine", "Allen", "F", 1765, 1830, 40, 41],
    [44, "John Hensleigh", "Allen", "M", 1769, 1843, 40, 41],
    [45, "Louisa Jane", "Allen", "F", 1771, 1836, 40, 41],
    [46, "Jessie", "Allen", "F", 1777, 1853, 40, 41],
    [47, "Frances", "Allen", "F", 1781, 1875, 40, 41],
    [48, "James", "Mackintosh", "M", 1765, 1832, 0, 0],
    [49, "Jean Charles", "de Sismondi", "M", 1773, 1842, 0, 0],
    [60, "Sarah Elizabeth", "Wedgwood", "F", 1793, 1880, 5, 42],
    [61, "Josiah (III)", "Wedgwood", "M", 1795, 1880, 5, 42],
    [62, "Charlotte", "Wedgwood", "F", 1797, 1862, 5, 42],
    [63, "Henry Allen", "Wedgwood", "M", 1799, 1885, 5, 42],
    [64, "Francis", "Wedgwood", "M", 1800, 1888, 5, 42],
    [65, "Hensleigh", "Wedgwood", "M", 1803, 1891, 5, 42],
    [66, "Frances", "Wedgwood", "F", 1806, 1832, 5, 42],
    [67, "Emma", "Wedgwood", "F", 1808, 1896, 5, 42],
    [70, "John Allen", "Wedgwood", "M", 1796, 1882, 4, 45],
    [71, "Jessie", "Wedgwood", "F", 1804, 1872, 4, 45],
    [80, "Marianne", "Darwin", "F", 1798, 1858, 24, 3],
    [81, "Caroline", "Darwin", "F", 1800, 1888, 24, 3],
    [82, "Susan", "Darwin", "F", 1803, 1866, 24, 3],
    [83, "Erasmus Alvey", "Darwin", "M", 1804, 1881, 24, 3],
    [84, "Charles Robert", "Darwin", "M", 1809, 1882, 24, 3],
    [85, "Emily Catherine", "Darwin", "F", 1810, 1866, 24, 3],
    [90, "Frances (Fanny)", "Mackintosh", "F", 1800, 1889, 48, 43],
    [91, "Charles", "Langton", "M", 1801, 1886, 0, 0],
    [92, "Frances", "Mosley", "F", 1807, 1874, 0, 0],
    [100, "William Erasmus", "Darwin", "M", 1839, 1914, 84, 67],
    [101, "Anne Elizabeth", "Darwin", "F", 1841, 1851, 84, 67],
    [102, "Henrietta Emma", "Darwin", "F", 1843, 1927, 84, 67],
    [103, "George Howard", "Darwin", "M", 1845, 1912, 84, 67],
    [104, "Elizabeth", "Darwin", "F", 1847, 1926, 84, 67],
    [105, "Francis", "Darwin", "M", 1848, 1925, 84, 67],
    [106, "Leonard", "Darwin", "M", 1850, 1943, 84, 67],
    [107, "Horace", "Darwin", "M", 1851, 1928, 84, 67],
    [110, "Katherine Elizabeth Sophy", "Wedgwood", "F", 1842, 1911, 61, 81],
    [111, "Margaret Susan", "Wedgwood", "F", 1843, 1937, 61, 81],
    [112, "Lucy Caroline", "Wedgwood", "F", 1846, 1919, 61, 81],
    [120, "Frances Julia", "Wedgwood", "F", 1833, 1913, 65, 90],
    [121, "James Mackintosh", "Wedgwood", "M", 1834, 1874, 65, 90],
    [122, "Ernest Hensleigh", "Wedgwood", "M", 1837, 1898, 65, 90],
    [123, "Katherine Euphemia (Effie)", "Wedgwood", "F", 1839, 1931, 65, 90],
    [124, "Alfred Allen", "Wedgwood", "M", 1842, 1892, 65, 90],
    [125, "Hope Elizabeth", "Wedgwood", "F", 1844, 1935, 65, 90],
    [130, "Godfrey", "Wedgwood", "M", 1833, 1905, 64, 92],
    [131, "Clement Francis", "Wedgwood", "M", 1840, 1889, 64, 92],
    [132, "Laurence", "Wedgwood", "M", 1844, 1913, 64, 92],
    [140, "Thomas Henry", "Farrer", "M", 1819, 1899, 0, 0],
    [141, "Frances", "Erskine", "F", null, 1870, 0, 0],
    [142, "Ida", "Farrer", "F", 1854, 1946, 140, 141],
    [143, "Arthur", "Vaughan Williams", "M", 1834, 1875, 0, 0],
    [144, "Maud", "du Puy", "F", 1861, 1947, 0, 0],
    [145, "Amy", "Ruck", "F", 1850, 1876, 0, 0],
    [146, "Richard Buckley", "Litchfield", "M", 1832, 1903, 0, 0],
    [147, "Emily Catherine", "Rendel", "F", null, null, 0, 0],
    [150, "Ralph", "Vaughan Williams", "M", 1872, 1958, 143, 111],
    [151, "Hervey", "Vaughan Williams", "M", 1869, 1944, 143, 111],
    [152, "Margaret", "Vaughan Williams", "F", 1870, 1931, 143, 111],
    [160, "Gwendolen Mary", "Darwin", "F", 1885, 1957, 103, 144],
    [161, "Charles Galton", "Darwin", "M", 1887, 1962, 103, 144],
    [162, "Margaret Elizabeth", "Darwin", "F", 1890, 1974, 103, 144],
    [163, "William Robert", "Darwin", "M", 1894, 1970, 103, 144],
    [165, "Bernard", "Darwin", "M", 1876, 1961, 105, 145],
    [170, "Erasmus", "Darwin", "M", 1881, 1915, 107, 142],
    [171, "Ruth Frances", "Darwin", "F", 1883, 1973, 107, 142],
    [172, "Emma Nora", "Darwin", "F", 1885, 1989, 107, 142],
    [175, "Josiah Clement", "Wedgwood", "M", 1872, 1943, 131, 147],
    [176, "Ralph", "Wedgwood", "M", 1874, 1956, 131, 147],
    [180, "Adeline", "Fisher", "F", 1870, 1951, 0, 0],
    [181, "Jacques", "Raverat", "M", 1885, 1925, 0, 0],
    [182, "Geoffrey", "Keynes", "M", 1887, 1982, 0, 0],
    [183, "Alan", "Barlow", "M", 1881, 1968, 0, 0],
    [190, "Richard Darwin", "Keynes", "M", 1919, 2010, 182, 162],
    [191, "Quentin", "Keynes", "M", 1921, 2003, 182, 162],
    [192, "Erasmus Darwin", "Barlow", "M", 1915, 2005, 183, 172],
    [193, "Elisabeth", "Raverat", "F", 1916, null, 181, 160],
    [194, "Sophie", "Raverat", "F", 1919, null, 181, 160],
];

// [a, b, marriage year]
const MARRIAGES = [
    [1, 2, 1764], [20, 21, 1757], [40, 41, 1763], [24, 3, 1796], [4, 45, 1794], [5, 42, 1792], [48, 43, 1798],
    [49, 46, 1819], [61, 81, 1837], [84, 67, 1839], [63, 71, 1830], [65, 90, 1832], [91, 62, 1832], [91, 85, 1863],
    [64, 92, 1832], [130, 125, 1876], [140, 141, 1854], [140, 123, 1873], [107, 142, 1880], [143, 111, 1868],
    [103, 144, 1884], [105, 145, 1874], [146, 102, 1871], [131, 147, 1871], [150, 180, 1897], [181, 160, 1911],
    [182, 162, 1917], [183, 172, 1911],
];

export const EXAMPLE_FAMILIES = [
    { label: "Wedgwood", keys: "1, 2" },
    { label: "Darwin", keys: "20, 21" },
    { label: "Allen", keys: "40, 41" },
    { label: "Farrer", keys: "140, 141" },
];

export function examplePeople() {
    const m = new Map();
    for (const [id, first, last, g, b, d, f, mo] of PEOPLE)
        m.set(id, { id, wt: "", first, last, lastCur: "", g, b, d, f, m: mo, sp: [], living: false, est: {} });
    for (const [a, b, y] of MARRIAGES) {
        m.get(a).sp.push({ id: b, year: y });
        m.get(b).sp.push({ id: a, year: y });
    }
    return m;
}
