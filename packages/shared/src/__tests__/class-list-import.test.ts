import { describe, expect, it } from 'vitest';
import { groupLabelKey, parseClassList } from '../import/csv';

describe('parseClassList', () => {
  it('reads a range pasted from Excel, with Vietnamese headers', () => {
    const pasted = [
      'MSSV\tHọ và tên\tEmail\tNhóm\tMã case',
      '2511150001\tNguyễn Văn An\tAn@FTU.edu.vn\tNhóm 1\tCASE01',
      '2511150002\tTrần Thị Bình\tbinh@ftu.edu.vn\t\t',
    ].join('\r\n');

    const result = parseClassList(pasted);

    expect(result.problems).toEqual([]);
    expect(result.hasGroupColumn).toBe(true);
    expect(result.hasCaseColumn).toBe(true);
    expect(result.rows).toEqual([
      {
        line: 2,
        row: {
          studentId: '2511150001',
          fullName: 'Nguyễn Văn An',
          email: 'an@ftu.edu.vn',
          group: 'Nhóm 1',
          caseCode: 'CASE01',
        },
      },
      // An empty group or case means "not decided yet", not a mistake.
      {
        line: 3,
        row: { studentId: '2511150002', fullName: 'Trần Thị Bình', email: 'binh@ftu.edu.vn' },
      },
    ]);
  });

  it('still reads a plain three-column roster', () => {
    const result = parseClassList('studentId,fullName,email\nSV001,Nguyen Van A,a@x.edu.vn\n');
    expect(result.problems).toEqual([]);
    expect(result.hasGroupColumn).toBe(false);
    expect(result.rows[0]?.row).toEqual({
      studentId: 'SV001',
      fullName: 'Nguyen Van A',
      email: 'a@x.edu.vn',
    });
  });

  it('names the required columns that are missing', () => {
    const result = parseClassList('Nhóm,Case\n1,CASE01\n');
    expect(result.rows).toEqual([]);
    expect(result.problems[0]).toMatchObject({
      messageKey: 'errors.importMissingColumns',
      value: 'studentId, fullName, email',
    });
  });

  it('reports a duplicate student, whatever the case of the code or address', () => {
    const result = parseClassList(
      'mssv;ho ten;email\nsv001;A A;a@x.edu.vn\nSV001;B B;b@x.edu.vn\nsv002;C C;A@X.EDU.VN\n',
    );
    expect(result.rows).toHaveLength(1);
    expect(result.problems.map((problem) => problem.messageKey)).toEqual([
      'errors.importDuplicateStudentId',
      'errors.importDuplicateEmail',
    ]);
  });
});

describe('groupLabelKey', () => {
  it('reads the same group however people write its number', () => {
    for (const label of ['3', '03', 'Nhóm 3', 'nhom 03', 'Group 3', 'G03', 'N3', ' NHÓM  3 ']) {
      expect(groupLabelKey(label).number).toBe(3);
    }
  });

  it('matches a group without a number by its name, ignoring accents and case', () => {
    expect(groupLabelKey('Nhóm Sao Mai')).toEqual({ number: null, name: 'nhom sao mai' });
    expect(groupLabelKey('NHOM SAO MAI').name).toBe(groupLabelKey('Nhóm Sao Mai').name);
  });
});
