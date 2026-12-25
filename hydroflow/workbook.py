"""Оформленный отчёт о ходе проекта."""
from io import BytesIO

from openpyxl import Workbook
from openpyxl.cell.cell import ILLEGAL_CHARACTERS_RE
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter


STATUSES = {'new': 'Новая', 'work': 'В работе', 'review': 'На проверке', 'done': 'Завершена'}
PRIORITIES = {'low': 'Низкий', 'medium': 'Средний', 'high': 'Высокий', 'critical': 'Критический'}


def write_sheet(sheet, headers, rows, widths):
    sheet.append(headers)
    for row in rows:
        sheet.append([ILLEGAL_CHARACTERS_RE.sub('', value) if isinstance(value, str) else value for value in row])
        for cell, value in zip(sheet[sheet.max_row], row):
            if isinstance(value, str):
                cell.data_type = 's'
                cell.alignment = Alignment(wrap_text=True, vertical='top')
    for cell in sheet[1]:
        cell.font = Font(bold=True, color='FFFFFF')
        cell.fill = PatternFill('solid', fgColor='174575')
    for index, width in enumerate(widths, 1):
        sheet.column_dimensions[get_column_letter(index)].width = width
    sheet.freeze_panes = 'A2'
    sheet.auto_filter.ref = sheet.dimensions


def project_xlsx(report):
    workbook = Workbook()
    summary = workbook.active
    summary.title = 'Обзор'
    write_sheet(summary, ('Показатель', 'Значение'),
                [('Проект', report['project']), ('Задач', report['total_tasks']),
                 ('Завершено', report['done']), ('Просрочено', report['overdue']),
                 ('Выполнено, %', report['progress']), ('Требований', report['requirements']),
                 ('Согласовано', report['approved_requirements']), ('Документов', report['documents'])],
                (27, 55))
    rows = [(t['id'], t['title'], STATUSES[t['status']], PRIORITIES[t['priority']],
             t['planned_end'], t['requirement_id']) for t in report['tasks']]
    write_sheet(workbook.create_sheet('Задачи'),
                ('ID', 'Задача', 'Статус', 'Приоритет', 'Срок', 'ID требования'), rows,
                (10, 52, 18, 18, 15, 17))
    output = BytesIO()
    workbook.save(output)
    return output.getvalue()
